import type {
  CreateCustomDieRequestDto,
  CreateCustomDieSymbolRequestDto,
  CustomDiceCatalogDto,
  CustomDieDto,
  CustomDieFaceDto,
  CustomDieSymbolDto,
  PlanLimits,
  UpdateCustomDieRequestDto,
  UpdateCustomDieSymbolRequestDto,
} from '@lorkarium/contracts';
import type { AssetsDao } from '../assets/assets.dao';
import type { ClockPort } from '../auth/clock.port';
import type { CampaignMembersDao } from '../campaigns/campaign-members.dao';
import type { CampaignsDao } from '../campaigns/campaigns.dao';
import { CampaignNotFoundError } from '../campaigns/campaigns.error';
import { memberAccessOf, viewerAccessOf } from '../campaigns/member-access';
import { effectiveLimitsOf, PlanLimitsBo } from '../plans/plan-limits.bo';
import type { CustomDicePublisherPort } from './custom-dice-publisher.port';
import { CustomDiceBo, faceImageIdsOf, type SymbolPairWrite } from './custom-dice.bo';
import type { CustomDiceDao } from './custom-dice.dao';
import { SymbolInUseError } from './custom-dice.error';
import { toCustomDiceCatalogDto, toSymbolWrite } from './custom-dice.mapper';

/** Who acts and on which table: the session's user and the route's table, never the body's. */
export type CustomDiceRequester = Readonly<{ userId: string; campaignId: string }>;

export type CustomDiceDaos = Readonly<{
  campaigns: Pick<CampaignsDao, 'lockWithOwner' | 'findOwnerPlan'>;
  dice: Pick<
    CustomDiceDao,
    | 'listOf'
    | 'symbolsOf'
    | 'insertDie'
    | 'updateDie'
    | 'deleteDie'
    | 'setFaceAssets'
    | 'diceUsingSymbol'
    | 'insertSymbol'
    | 'updateSymbol'
    | 'deleteSymbol'
  >;
  assets: Pick<AssetsDao, 'findManyInCampaign'>;
}>;

export type CustomDiceServiceDeps = Readonly<{
  members: Pick<CampaignMembersDao, 'findMembership'>;
  read: Pick<CustomDiceDaos, 'campaigns' | 'dice'>;
  transaction: <T>(work: (daos: CustomDiceDaos) => Promise<T>) => Promise<T>;
  publisher: CustomDicePublisherPort;
  clock: ClockPort;
}>;

// What a write works with: the DAOs of its transaction, the rules over the locked catalog and
// the limits of the owner's plan, read under the same lock.
type CatalogEdit = Readonly<{ daos: CustomDiceDaos; rules: CustomDiceBo; limits: PlanLimits }>;

type Edited<T> = Readonly<{ value: T; catalog: CustomDiceCatalogDto }>;

/** The custom dice and symbols of a table: every member reads them, only a master writes. Every
 *  write locks the table with its owner's plan (`lockWithOwner`), saves, commits and only then
 *  tells the whole table the new catalog (`customDice:changed`). A new die counts against the
 *  plan (`customDice`); a die past it is read only (deleting it still passes).
 *
 *  Example: `await customDice.createDie({ userId, campaignId }, { code: 'F', name: 'Fate', shape: 'd6', faces })` */
export class CustomDiceService {
  constructor(private readonly deps: CustomDiceServiceDeps) {}

  async catalog(requester: CustomDiceRequester): Promise<CustomDiceCatalogDto> {
    const { campaignId, userId } = requester;
    await viewerAccessOf(this.deps.members, campaignId, userId);
    const owner = await this.deps.read.campaigns.findOwnerPlan(campaignId);
    if (!owner) throw new CampaignNotFoundError(requester);
    return catalogOf(this.deps.read.dice, campaignId, effectiveLimitsOf(owner));
  }

  async createDie(
    requester: CustomDiceRequester,
    input: CreateCustomDieRequestDto,
  ): Promise<CustomDieDto> {
    const edited = await this.edit(requester, 'create a custom die', async (edit) => {
      const { daos, rules, limits } = edit;
      PlanLimitsBo.requireRoom('customDice', rules.diceCount, 1, limits);
      rules.requireDieRoom();
      rules.requireFreeCode(input.code);
      rules.requireDie(input);
      const images = await requireFaceImages(edit, requester.campaignId, input.faces);
      const saved = await daos.dice.insertDie(requester.campaignId, input);
      if (images.length > 0) await daos.dice.setFaceAssets(saved.id, images);
      return saved.id;
    });
    return dieIn(edited);
  }

  /** Renames and/or replaces the faces; code and shape stay. Past the plan: PLAN_LIMIT readOnly. */
  async updateDie(
    requester: CustomDiceRequester,
    dieId: string,
    input: UpdateCustomDieRequestDto,
  ): Promise<CustomDieDto> {
    const edited = await this.edit(requester, `edit custom die ${dieId}`, async (edit) => {
      const { daos, rules, limits } = edit;
      const { campaignId } = requester;
      const { die, rank } = rules.dieOf(dieId);
      PlanLimitsBo.requireEditable('customDice', rank, limits);
      if (input.faces) rules.requireDie({ ...die, faces: input.faces });
      const images = input.faces && (await requireFaceImages(edit, campaignId, input.faces));
      await daos.dice.updateDie(campaignId, dieId, input);
      // Replaced faces always rewrite the set: an image no face shows any more is let go.
      if (images) await daos.dice.setFaceAssets(dieId, images);
      return dieId;
    });
    return dieIn(edited);
  }

  async deleteDie(requester: CustomDiceRequester, dieId: string): Promise<void> {
    await this.edit(requester, `delete custom die ${dieId}`, async ({ daos, rules }) => {
      rules.dieOf(dieId);
      await daos.dice.deleteDie(requester.campaignId, dieId);
    });
  }

  /** A new symbol; its pair, if any, is written on the partner too. */
  async createSymbol(
    requester: CustomDiceRequester,
    input: CreateCustomDieSymbolRequestDto,
  ): Promise<CustomDieSymbolDto> {
    const edited = await this.edit(requester, 'create a die symbol', async ({ daos, rules }) => {
      rules.requireSymbolRoom();
      rules.requireFreeSymbolName(input.name, null);
      const saved = await daos.dice.insertSymbol(requester.campaignId, toSymbolWrite(input));
      await writePairs(daos, requester.campaignId, rules.pairWrites(saved.id, input.cancels));
      return saved.id;
    });
    return symbolIn(edited);
  }

  /** Replaces the symbol whole; the old partner loses the pair and the new one gains it. */
  async updateSymbol(
    requester: CustomDiceRequester,
    symbolId: string,
    input: UpdateCustomDieSymbolRequestDto,
  ): Promise<CustomDieSymbolDto> {
    const edited = await this.edit(requester, `edit die symbol ${symbolId}`, async (edit) => {
      const { daos, rules } = edit;
      rules.symbolOf(symbolId);
      rules.requireFreeSymbolName(input.name, symbolId);
      const pairs = rules.pairWrites(symbolId, input.cancels);
      await daos.dice.updateSymbol(requester.campaignId, symbolId, toSymbolWrite(input));
      await writePairs(daos, requester.campaignId, pairs);
      return symbolId;
    });
    return symbolIn(edited);
  }

  /** Refused while a face gives it (SYMBOL_IN_USE, citing the dice); its partner loses the pair. */
  async deleteSymbol(requester: CustomDiceRequester, symbolId: string): Promise<void> {
    await this.edit(requester, `delete die symbol ${symbolId}`, async ({ daos, rules }) => {
      rules.symbolOf(symbolId);
      const users = await daos.dice.diceUsingSymbol(requester.campaignId, symbolId);
      if (users.length > 0) throw new SymbolInUseError(symbolId, users);
      await daos.dice.deleteSymbol(requester.campaignId, symbolId);
    });
  }

  private async edit<T>(
    requester: CustomDiceRequester,
    action: string,
    work: (edit: CatalogEdit) => Promise<T>,
  ): Promise<Edited<T>> {
    const { campaignId, userId } = requester;
    CustomDiceBo.requireManager(
      await memberAccessOf(this.deps.members, campaignId, userId),
      action,
    );
    const edited = await this.deps.transaction(async (daos) => {
      const table = await daos.campaigns.lockWithOwner(campaignId);
      if (!table) throw new CampaignNotFoundError(requester);
      const limits = effectiveLimitsOf(table.owner);
      const value = await work({ daos, rules: await rulesOf(daos, campaignId), limits });
      return { value, catalog: await catalogOf(daos.dice, campaignId, limits) };
    });
    const at = this.deps.clock.now().toISOString();
    this.deps.publisher.customDiceChanged({ campaignId, catalog: edited.catalog, at });
    return edited;
  }
}

async function rulesOf(daos: CustomDiceDaos, campaignId: string): Promise<CustomDiceBo> {
  const [dice, symbols] = [
    await daos.dice.listOf(campaignId),
    await daos.dice.symbolsOf(campaignId),
  ];
  return new CustomDiceBo({ campaignId, dice, symbols });
}

async function catalogOf(
  dice: Pick<CustomDiceDaos['dice'], 'listOf' | 'symbolsOf'>,
  campaignId: string,
  limits: PlanLimits,
): Promise<CustomDiceCatalogDto> {
  const symbols = await dice.symbolsOf(campaignId);
  return toCustomDiceCatalogDto(symbols, await dice.listOf(campaignId), limits);
}

async function requireFaceImages(
  { daos, rules }: CatalogEdit,
  campaignId: string,
  faces: readonly CustomDieFaceDto[],
): Promise<string[]> {
  const ids = faceImageIdsOf(faces);
  if (ids.length === 0) return [];
  return rules.requireFaceImages(faces, await daos.assets.findManyInCampaign(campaignId, ids));
}

async function writePairs(
  daos: CustomDiceDaos,
  campaignId: string,
  pairs: readonly SymbolPairWrite[],
): Promise<void> {
  for (const pair of pairs) await daos.dice.updateSymbol(campaignId, pair.id, pair.write);
}

function dieIn(edited: Edited<string>): CustomDieDto {
  const die = edited.catalog.dice.find((row) => row.id === edited.value);
  if (!die) throw new Error(`custom die ${edited.value} is missing from the catalog just saved`);
  return die;
}

function symbolIn(edited: Edited<string>): CustomDieSymbolDto {
  const symbol = edited.catalog.symbols.find((row) => row.id === edited.value);
  if (!symbol) throw new Error(`symbol ${edited.value} is missing from the catalog just saved`);
  return symbol;
}
