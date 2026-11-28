import {
  changeSceneOf,
  publishSeers,
  publishTokenChange,
  seersBeforeOf,
  seersShiftOf,
  type ChangeScene,
  type PublishedSeers,
} from './token-veil';
import {
  TOKEN_FORMS_MAX,
  type LinkTokenToCharacterCommandDto,
  type UnlinkTokenFromCharacterCommandDto,
} from '@lorkarium/contracts';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { memberAccessOf } from '../campaigns/member-access';
import type { CharacterPublisherPort } from '../characters/character-publisher.port';
import type { CharacterRow } from '../characters/characters.dao';
import {
  inLockedCharactersAndGrid,
  type CharactersAndGridChange,
  type LockedGridMaybeCharacters,
  type SavedInCharactersAndGrid,
} from '../characters/locked-characters-grid';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import { gridEventBase } from '../scenes/locked-scene';
import type { ScenePo } from '../scenes/scenes.po';
import { CharacterLinkBo } from './character-link.bo';
import { publishCharactersChange } from './character-writes';
import { characterIn, identityOf } from './linked-token';
import { mergedFormsOf } from './token-forms.bo';
import {
  tokenIn,
  withConditions,
  type TokenTransactionRunner,
  type TokenWithConditions,
  type TokenWriteDaos,
} from './token-transaction';
import type { TokenRow } from './tokens.dao';
import type { TokenFormInputPo } from './tokens.po';

type Envelope = 'actionId' | 'campaignId';
export type LinkTokenToCharacter = Omit<LinkTokenToCharacterCommandDto, Envelope>;
export type UnlinkTokenFromCharacter = Omit<UnlinkTokenFromCharacterCommandDto, Envelope>;

export type TokenLinkServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: TokenTransactionRunner;
  publisher: BoardPublisherPort;
  /** Where the forms a character took from a linked token are told (`character:changed`). */
  characterPublisher: CharacterPublisherPort;
  clock: ClockPort;
}>;

type Locked = LockedGridMaybeCharacters<TokenWriteDaos>;
type Relinked = Readonly<{
  token: TokenWithConditions;
  veiled: ChangeScene;
  seers: PublishedSeers | null;
  /** The character that took the token's forms (`[]` when it took none). */
  shared: readonly CharacterRow[];
}>;

/** Links a grid token to a character of the table and back, master only. The characters are
 *  locked before the grid; the grid gets a version, and the characters too only when the token
 *  brought forms the character lacks. The token goes to the grid as `token:updated`, each audience
 *  its own.
 *
 *  Example: `await tokenLink.link(ana.id, campaignId, { sceneId, tokenId: kaelId, characterId: lyraId })` */
export class TokenLinkService {
  constructor(private readonly deps: TokenLinkServiceDeps) {}

  /** The token wears the character: its own bars, conditions and controllers go, and the forms
   *  the character lacks join its list (nobody loses a form by linking).
   *  CHARACTER_ALREADY_PLACED when the token already wears one or the grid already has the
   *  character's; CHARACTER_NOT_FOUND for a character of another table. */
  async link(userId: string, campaignId: string, command: LinkTokenToCharacter): Promise<number> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    access.requireMaster('link a token to a character');
    const rules = new CharacterLinkBo();
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await inLockedCharactersAndGrid(this.deps.transaction, address, (locked) =>
      this.linkIn(locked, rules, command),
    );
    return this.published(campaignId, saved);
  }

  /** The token keeps a copy of what it showed (the character's identity, bars, controllers,
   *  conditions and forms) and stops wearing the character, which stays. TOKEN_NOT_LINKED otherwise. */
  async unlink(
    userId: string,
    campaignId: string,
    command: UnlinkTokenFromCharacter,
  ): Promise<number> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    access.requireMaster('unlink a token from its character');
    const rules = new CharacterLinkBo();
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await inLockedCharactersAndGrid(this.deps.transaction, address, (locked) =>
      this.unlinkIn(locked, rules, command.tokenId),
    );
    return this.published(campaignId, saved);
  }

  private async linkIn(
    { daos, scene }: Locked,
    rules: CharacterLinkBo,
    { tokenId, characterId }: LinkTokenToCharacter,
  ): Promise<CharactersAndGridChange<Relinked>> {
    const found = await tokenIn(daos, scene, scene.campaignId, tokenId);
    rules.requireFree(found.token);
    const worn = await characterIn(daos, scene.campaignId, characterId);
    const placed = await daos.characterLinks.placedOn(scene.id, characterId);
    rules.requireNotPlaced(tokenId, characterId, placed);
    const merged = mergedFormsOf<TokenFormInputPo>(worn.forms, found.forms, TOKEN_FORMS_MAX);
    const tookForms = merged.length > worn.forms.length;
    if (tookForms) await daos.characters.replaceForms(characterId, merged);
    // A character without phases takes the token's; one with its own keeps them.
    const tookPhases = worn.barPhases.length === 0 && found.barPhases.length > 0;
    if (tookPhases) await daos.characters.replaceBarPhases(characterId, found.barPhases);
    const seers = await seersBeforeOf(daos, scene.id, found.token.magicSight !== null);
    await daos.characterLinks.adopt(tokenId, characterId);
    const change = await relinked(daos, scene, found, { seers, at: this.now() });
    if (!tookForms && !tookPhases) return change;
    const shared = [await characterIn(daos, scene.campaignId, characterId)];
    return { ...change, value: { ...change.value, shared }, characters: true };
  }

  // The token as read is already composed: its identity is the character's.
  private async unlinkIn(
    { daos, scene }: Locked,
    rules: CharacterLinkBo,
    tokenId: string,
  ): Promise<CharactersAndGridChange<Relinked>> {
    const found = await tokenIn(daos, scene, scene.campaignId, tokenId);
    const characterId = rules.linkedOf(found.token);
    const { forms } = found;
    const { activeFormId } = found.token;
    const worn = { forms, activeFormId };
    const seers = await seersBeforeOf(daos, scene.id, found.token.magicSight !== null);
    await daos.characterLinks.release(tokenId, characterId, identityOf(found.token), worn);
    return relinked(daos, scene, found, { seers, at: this.now() });
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }

  private published(campaignId: string, saved: SavedInCharactersAndGrid<Relinked>): number {
    const { token, veiled, shared, seers } = saved.value;
    publishSeers(this.deps.publisher, seers);
    const outlet = { publisher: this.deps.characterPublisher, clock: this.deps.clock };
    publishCharactersChange(outlet, campaignId, saved.characters, shared);
    if (!saved.grid) return saved.version;
    const base = gridEventBase(campaignId, saved.grid, this.deps.clock);
    publishTokenChange(this.deps.publisher, 'token:updated', base, token, veiled);
    return saved.version;
  }
}

// The token as saved, with its conditions, and the veil a change of its control may draw.
async function relinked(
  daos: TokenWriteDaos,
  scene: ScenePo,
  before: TokenRow,
  seersBefore: Readonly<{ seers: readonly string[] | null; at: string }>,
): Promise<CharactersAndGridChange<Relinked>> {
  const after = await tokenIn(daos, scene, scene.campaignId, before.token.id);
  const token = await withConditions(daos, after);
  const veiled = await changeSceneOf(daos, scene, before, after, false);
  const seers = await seersShiftOf(daos, scene, seersBefore.seers, seersBefore.at);
  return { value: { token, veiled, shared: [], seers }, grid: true, characters: false };
}
