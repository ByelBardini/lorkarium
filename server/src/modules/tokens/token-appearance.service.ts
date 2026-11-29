import { cutsOf, entriesSeenBy, pausesSeenBy, tokenIdsSeenBy, veilOf } from './token-veil.mapper';
import { publishVeiledLights, veiledWriteOf, withSeersOf, type VeiledWrite } from './token-veil';
import type { GridEvent } from '../scenes/board-publisher.port';
import type {
  FaceTokensCommandDto,
  PatrolPauseDto,
  ResizeTokensCommandDto,
  RestyleTokensCommandDto,
  TokenStyleDto,
  TokensFacedDto,
  TokensResizedDto,
} from '@lorkarium/contracts';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import { memberAccessOf } from '../campaigns/member-access';
import type { BoardPublisherPort } from '../scenes/board-publisher.port';
import { inLockedGrid } from '../scenes/locked-scene';
import { placeInScene, requireBox, requireFacing } from './token-rules.bo';
import type { TokenBoxPo, TokenRow } from './tokens.dao';
import { lookAssetIdsOf, toTokenStylePo } from './token-aura.mapper';
import { splitStyle } from './linked-token';
import { withFramingAfter } from './token-framing.bo';
import { phaseImagesAfter, publishPhaseImages } from './token-phase-images';
import type { CharacterPublisherPort } from '../characters/character-publisher.port';
import type { CharacterRow } from '../characters/characters.dao';
import {
  inLockedGridWithCharacters,
  requireCharactersLock,
  type CharactersAndGridChange,
  type LockedGridMaybeCharacters,
} from '../characters/locked-characters-grid';
import { publishCharactersChange, restyleCharacters } from './character-writes';
import { pausePatrolsOf, pausedRowsOf, posedNowOf, withPatrolPauses } from './token-patrol-pause';
import {
  requireAssetsOf,
  tokenAccessOf,
  tokenPlanHoldOf,
  tokenPlanOf,
  tokensIn,
  type TokenTransactionRunner,
  type TokenWriteDaos,
} from './token-transaction';

type Envelope = 'actionId' | 'campaignId';
export type FaceTokens = Omit<FaceTokensCommandDto, Envelope>;
export type RestyleTokens = Omit<RestyleTokensCommandDto, Envelope>;
export type ResizeTokens = Omit<ResizeTokensCommandDto, Envelope>;

export type TokenAppearanceServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  transaction: TokenTransactionRunner;
  publisher: BoardPublisherPort;
  /** Where a restyle of a linked token's character is told (`character:changed`). */
  characterPublisher: CharacterPublisherPort;
  clock: ClockPort;
}>;

/** Where a group of tokens looks and how it looks, on the grid the command names, all or nothing
 *  in one version; neither is a secret, so everyone with that grid open gets the same event
 *  after the commit.
 *
 *  Example: `await appearance.faceMany(user.id, campaignId, { faces: [{ tokenId, facing: 45 }] })` */
export class TokenAppearanceService {
  constructor(private readonly deps: TokenAppearanceServiceDeps) {}

  /** Turning is moving: the master, or a controller of a token on the `tokens` layer. A turn with
   *  `expect` (the undo) is `STALE_UNDO` once someone turned the token since. A running patrol
   *  pauses where the token is now. */
  async faceMany(userId: string, campaignId: string, command: FaceTokens): Promise<number> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    const faces = command.faces.map(({ tokenId, facing }) => ({ tokenId, facing }));
    const address = { campaignId, sceneId: command.sceneId, access };
    const now = this.deps.clock.now();
    const saved = await inLockedGrid(this.deps.transaction, address, async ({ daos, scene }) => {
      const ids = command.faces.map((face) => face.tokenId);
      const posed = posedNowOf(await tokensIn(daos, scene, campaignId, ids), now);
      posed.rows.forEach((row, index) => {
        tokenAccessOf(access, row).requireMove('turn', row.token.layer);
        requireFacing(row.token.id, command.faces[index]?.expect?.facing, row.token.facing);
      });
      await daos.tokens.faceMany(scene.id, faces);
      const faced = posed.rows.map((row, index) =>
        withFields(row, { facing: faces[index]?.facing }),
      );
      return pausedWriteOf(daos, scene.id, posed.steps, faced);
    });
    const at = now.toISOString();
    const { version, sceneId } = saved;
    const event = withPatrolPauses({ campaignId, sceneId, version, at, faces }, saved.value.pauses);
    this.deps.publisher.tokensFaced(event, cutsOf(event, saved.value.veil, FACES_SEEN_BY));
    publishVeiledLights(this.deps.publisher, { campaignId, sceneId, at }, saved.value.lights);
    return saved.version;
  }

  /** The look is the controllers' to choose, on any layer (like the bars). On a linked token
   *  the image, frame, defeat mark and aura are its character's (one `character:changed`); the
   *  flips and the light switch stay its own in the grid. Every image (the token's, the aura's) must be an
   *  asset of the table, and an aura of a kind a token lacks must be one the table's plan has. */
  async restyleMany(userId: string, campaignId: string, command: RestyleTokens): Promise<number> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    const address = { campaignId, sceneId: command.sceneId, access };
    const saved = await inLockedGridWithCharacters(
      this.deps.transaction,
      address,
      async (locked) => {
        const rows = await tokensIn(locked.daos, locked.scene, campaignId, command.tokenIds);
        for (const row of rows) tokenAccessOf(access, row).requireControl('restyle');
        tokenPlanOf(locked.scene).requireAuraOnEach(rows.map(tokenPlanHoldOf), command.style.aura);
        await requireAssetsOf(locked.daos, campaignId, lookAssetIdsOf(command.style));
        const style = withFramingAfter(rows.map(imageOf), command.style);
        const restyled = await restyleIn(locked, rows, style);
        const veiled = await litWriteOf(locked.daos, locked.scene.id, rows, style);
        const phaseImages = await phaseImagesAfter(rows, () =>
          tokensIn(locked.daos, locked.scene, campaignId, command.tokenIds),
        );
        return { ...restyled, value: { ...restyled.value, veiled, phaseImages } };
      },
    );
    const at = this.deps.clock.now().toISOString();
    const { grid, characters, veiled, phaseImages } = saved.value;
    const outlet = { publisher: this.deps.characterPublisher, clock: this.deps.clock };
    publishCharactersChange(outlet, campaignId, saved.characters, characters);
    if (saved.grid && grid) {
      const event = { campaignId, ...saved.grid, at, ...grid };
      this.deps.publisher.tokensRestyled(event, cutsOf(event, veiled.veil, tokenIdsSeenBy));
      const base = { campaignId, ...saved.grid, at };
      publishPhaseImages(this.deps.publisher, base, phaseImages, veiled.veil);
      const address = { campaignId, sceneId: saved.grid.sceneId, at };
      publishVeiledLights(this.deps.publisher, address, veiled.lights);
    }
    return saved.version;
  }

  /** The size is the controllers' to choose, on any layer (like the look). The box must fit the
   *  scene, and a resize with `expect` (the undo) is `STALE_UNDO` once the box changed since. A
   *  running patrol pauses where the token is now. */
  async resizeMany(userId: string, campaignId: string, command: ResizeTokens): Promise<number> {
    const access = await memberAccessOf(this.deps.members, campaignId, userId);
    const resizes = command.resizes.map(boxOf);
    const address = { campaignId, sceneId: command.sceneId, access };
    const now = this.deps.clock.now();
    const saved = await inLockedGrid(this.deps.transaction, address, async ({ daos, scene }) => {
      const ids = resizes.map((box) => box.tokenId);
      const posed = posedNowOf(await tokensIn(daos, scene, campaignId, ids), now);
      posed.rows.forEach((row, index) => {
        tokenAccessOf(access, row).requireControl('resize');
        const resize = command.resizes[index];
        if (resize) placeInScene(scene, resize, resize);
        requireBox(row.token.id, resize?.expect, row.token);
      });
      await daos.tokens.resizeMany(scene.id, resizes);
      const resized = posed.rows.map((row, index) => withFields(row, resizes[index] ?? {}));
      const phaseImages = await phaseImagesAfter(posed.rows, () =>
        tokensIn(daos, scene, campaignId, ids),
      );
      return { ...(await pausedWriteOf(daos, scene.id, posed.steps, resized)), phaseImages };
    });
    const at = now.toISOString();
    const { version, sceneId } = saved;
    const resizedEvent = { campaignId, sceneId, version, at, resizes };
    const event = withPatrolPauses(resizedEvent, saved.value.pauses);
    this.deps.publisher.tokensResized(event, cutsOf(event, saved.value.veil, RESIZES_SEEN_BY));
    const base = { campaignId, sceneId, version, at };
    publishPhaseImages(this.deps.publisher, base, saved.value.phaseImages, saved.value.veil);
    publishVeiledLights(this.deps.publisher, { campaignId, sceneId, at }, saved.value.lights);
    return saved.version;
  }
}

type Restyled = Readonly<{ tokenIds: string[]; style: TokenStyleDto }>;

type RestyledParts = Readonly<{ grid: Restyled | null; characters: CharacterRow[] }>;

// Unlinked tokens take the whole style; linked ones their own part, their characters the shared
// one (the characters locked before any write).
async function restyleIn(
  locked: LockedGridMaybeCharacters<TokenWriteDaos>,
  rows: readonly TokenRow[],
  style: TokenStyleDto,
): Promise<CharactersAndGridChange<RestyledParts>> {
  const { shared } = splitStyle(style);
  const linked = rows.filter(({ token }) => token.characterId !== null);
  const sharedIds = Object.keys(shared).length > 0 ? linked.flatMap(characterIdOf) : [];
  if (sharedIds.length > 0) requireCharactersLock(locked);
  const grid = await restyleGrid(locked.daos, rows, linked, style);
  const { campaignId } = locked.scene;
  const look = toTokenStylePo(shared);
  const characters = await restyleCharacters(locked.daos, campaignId, sharedIds, look);
  return { value: { grid, characters }, grid: grid !== null, characters: characters.length > 0 };
}

// The grid's part: the whole style on the unlinked tokens, the own part on the linked ones.
async function restyleGrid(
  daos: TokenWriteDaos,
  rows: readonly TokenRow[],
  linked: readonly TokenRow[],
  style: TokenStyleDto,
): Promise<Restyled | null> {
  const { own } = splitStyle(style);
  const loose = rows.filter(({ token }) => token.characterId === null).map(idOf);
  const ownIds = Object.keys(own).length > 0 ? linked.map(idOf) : [];
  if (loose.length > 0) await daos.tokens.restyle(loose, toTokenStylePo(style));
  if (ownIds.length > 0) await daos.tokens.restyle(ownIds, toTokenStylePo(own));
  const tokenIds = [...loose, ...ownIds];
  return tokenIds.length > 0 ? { tokenIds, style: loose.length > 0 ? style : own } : null;
}

function characterIdOf({ token }: TokenRow): string[] {
  return token.characterId === null ? [] : [token.characterId];
}

function imageOf({ token }: TokenRow): string | null {
  return token.imageAssetId;
}

function idOf({ token }: TokenRow): string {
  return token.id;
}

function boxOf({ tokenId, col, row, width, height }: TokenBoxPo): TokenBoxPo {
  return { tokenId, col, row, width, height };
}

const FACES_SEEN_BY = pausesSeenBy(entriesSeenBy<GridEvent<TokensFacedDto>>('faces'));
const RESIZES_SEEN_BY = pausesSeenBy(entriesSeenBy<GridEvent<TokensResizedDto>>('resizes'));

// The row as the write left it (a light shines from where, and toward where, the token now is).
function withFields(row: TokenRow, fields: Partial<TokenRow['token']>): TokenRow {
  const defined = Object.entries(fields).filter(([, value]) => value !== undefined);
  return { ...row, token: { ...row.token, ...Object.fromEntries(defined) } };
}

// The running patrols among the rows as the write left them pause, then the veil of the write.
async function pausedWriteOf(
  daos: TokenWriteDaos,
  sceneId: string,
  steps: ReadonlyMap<string, number>,
  after: readonly TokenRow[],
): Promise<VeiledWrite & Readonly<{ pauses: PatrolPauseDto[] }>> {
  const pauses = await pausePatrolsOf(daos, sceneId, steps, after);
  return { ...(await veiledWriteOf(daos, sceneId, pausedRowsOf(after, pauses))), pauses };
}

// The veil of a restyle; the veiled lights only when the light was lit or put out.
async function litWriteOf(
  daos: TokenWriteDaos,
  sceneId: string,
  rows: readonly TokenRow[],
  style: TokenStyleDto,
): Promise<VeiledWrite> {
  if (style.lightLit === undefined)
    return { veil: await withSeersOf(daos, sceneId, veilOf(rows)), lights: null };
  return veiledWriteOf(
    daos,
    sceneId,
    rows.map((row) => withFields(row, { lightLit: style.lightLit })),
  );
}
