import type {
  DiceChosenDto,
  DiceRollCommandDto,
  DiceRolledDto,
  DiceRolledSecretlyDto,
} from '@lorkarium/contracts';
import { DICE_QUATERNION_SCALE } from '@lorkarium/game-core';
import type {
  DicePhysicsPort,
  DiceThrowRequest,
  DiceThrowResult,
} from '../../src/modules/dice/dice-physics.port';
import type { DicePublisherPort } from '../../src/modules/dice/dice-publisher.port';
import type { DiceStatsPort } from '../../src/modules/dice/dice-stats.port';
import type { DiceRandomPort } from '../../src/modules/dice/dice-random.port';
import type { CustomDiePo, CustomDieSymbolPo } from '../../src/modules/custom-dice/custom-dice.po';
import type { DiceCustomCatalogPort } from '../../src/modules/dice/dice-custom-catalog.port';
import type { DiceAudience } from '../../src/modules/dice/dice-roll.bo';
import { DiceChoiceService } from '../../src/modules/dice/dice-choice.service';
import { DiceService } from '../../src/modules/dice/dice.service';
import { PendingChoicesBo } from '../../src/modules/dice/pending-choices.bo';
import { ClockFake } from './auth-fakes';
import { ANA_ID } from './auth-factories';
import { MembershipReadsFake } from './campaigns-fakes';
import { BIA_ID, DUDA_ID, VHARN_ID, campaignMemberPo } from './campaigns-factories';
import { TableOwnerPlansFake } from './plan-account-fakes';
import { ProfilesDaoFake, profileRow } from './profiles-fakes';
import {
  FALHA_ID,
  LORK_ID,
  SUCESSO_ID,
  VANTAGEM_ID,
  customDiePo,
  customDieSymbolPo,
  faceOf,
  lorkFaces,
} from './custom-dice-fakes';

// ---------------------------------------------------------------------------------------------
// Random sources
// ---------------------------------------------------------------------------------------------

const UINT32 = 2 ** 32;

/** A repeatable `DiceRandomPort` over mulberry32: the same seed gives the same numbers, so a
 *  physics throw fed by it gives the same trajectory. `draws` counts every `unit()` taken.
 *
 *  Example: `new CannonDicePhysics(new SeededDiceRandomFake(7))` */
export class SeededDiceRandomFake implements DiceRandomPort {
  draws = 0;
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  unit(): number {
    this.draws += 1;
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let mixed = this.state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / UINT32;
  }

  face(sides: number): number {
    return Math.floor(this.unit() * sides) + 1;
  }
}

/** The `randomInt` stand-in of `CryptoDiceRandom`: answers `value` (or `exclusiveMax - 1` when
 *  `value` is `'max'`) and keeps every bound asked.
 *
 *  Example: `new CryptoDiceRandom(new FixedIntSourceFake(5).next).face(6) // 6` */
export class FixedIntSourceFake {
  readonly bounds: number[] = [];

  constructor(private readonly value: number | 'max') {}

  readonly next = (exclusiveMax: number): number => {
    this.bounds.push(exclusiveMax);
    return this.value === 'max' ? exclusiveMax - 1 : this.value;
  };
}

// ---------------------------------------------------------------------------------------------
// Roll service
// ---------------------------------------------------------------------------------------------

/** One pose at the origin, upright: the smallest valid `frames`. */
export const RESTING_FRAMES: readonly number[] = [0, 0, 0, 0, 0, 0, DICE_QUATERNION_SCALE];

/** A `DicePhysicsPort` that lands the queued `values` in order (one per modeled die, `1` once the
 *  queue is empty) and settles each die `settleAfterMs` after its wave starts. `throws` keeps
 *  every request.
 *
 *  Example: `new DicePhysicsFake([17]).throw({ kinds: ['d20'], aspect: 1, startMs: 0 })` */
export class DicePhysicsFake implements DicePhysicsPort {
  readonly throws: DiceThrowRequest[] = [];

  constructor(
    private readonly values: number[] = [],
    private readonly settleAfterMs = 1500,
  ) {}

  throw(request: DiceThrowRequest): DiceThrowResult {
    this.throws.push(request);
    const settleMs = request.startMs + this.settleAfterMs;
    const models = request.kinds.map((kind) => {
      const value = this.values.shift() ?? 1;
      return {
        kind,
        startMs: request.startMs,
        settleMs,
        frames: RESTING_FRAMES,
        value,
        rethrows: 0,
      };
    });
    return { models };
  }
}

/** A `DiceRandomPort` that answers the queued `faces` in order (`1` once empty); `asked` keeps
 *  the sides of every face drawn.
 *
 *  Example: `new DiceRandomFake([4]).face(7) // 4` */
export class DiceRandomFake implements DiceRandomPort {
  readonly asked: number[] = [];

  constructor(private readonly faces: number[] = []) {}

  face(sides: number): number {
    this.asked.push(sides);
    return this.faces.shift() ?? 1;
  }

  unit(): number {
    return 0.5;
  }
}

/** Every roll published, with its audience; `journal` reads `publish:full:table`,
 *  `publish:full:masters+<userIds>`, `publish:secret` and `publish:chosen:<audience>`.
 *
 *  Example: `expect(publisher.journal).toEqual([`publish:full:masters+${BIA_ID}`, 'publish:secret'])` */
export class DicePublisherFake implements DicePublisherPort {
  readonly journal: string[] = [];
  readonly full: DiceRolledDto[] = [];
  readonly secret: DiceRolledSecretlyDto[] = [];
  readonly chosenEvents: DiceChosenDto[] = [];

  rolled(event: DiceRolledDto, audience: DiceAudience): void {
    this.full.push(event);
    this.journal.push(`publish:full:${audienceKeyOf(audience)}`);
  }

  chosen(event: DiceChosenDto, audience: DiceAudience): void {
    this.chosenEvents.push(event);
    this.journal.push(`publish:chosen:${audienceKeyOf(audience)}`);
  }

  rolledSecretly(notice: DiceRolledSecretlyDto): void {
    this.secret.push(notice);
    this.journal.push('publish:secret');
  }
}

function audienceKeyOf(audience: DiceAudience): string {
  return audience.kind === 'table' ? 'table' : ['masters', ...audience.userIds].join('+');
}

/** The account dice counters in memory: `added` keeps each `{ userId, natural20s }` and the
 *  shared `journal` (the publisher's, to prove the order) reads `stats:<userId>+<natural20s>`.
 *
 *  Example: `new DiceStatsFake(publisher.journal)` */
export class DiceStatsFake implements DiceStatsPort {
  readonly added: Readonly<{ userId: string; natural20s: number }>[] = [];

  constructor(private readonly journal: string[] = []) {}

  async addRoll(userId: string, natural20s: number): Promise<void> {
    this.added.push({ userId, natural20s });
    this.journal.push(`stats:${userId}+${natural20s}`);
  }
}

// ---------------------------------------------------------------------------------------------
// Custom dice of the table
// ---------------------------------------------------------------------------------------------

/** The rows of a table's dice system, as the custom dice DAO reads them. */
export type TableDiceCatalog = Readonly<{
  dice: readonly CustomDiePo[];
  symbols: readonly CustomDieSymbolPo[];
}>;

export const DESAFIO_ID = '95a6b7c8-3c4d-4e5f-8a71-8293a4b5c6d7';
export const GENESE_ID = 'a6b7c8d9-4d5e-4f60-9b82-93a4b5c6d7e8';

/** Vharn's dice system: Lork d8 (`L8`: Sucesso ×4, one mixed Sucesso/Vantagem, 3 blanks), Fate
 *  d6 (`F`: +1, +1, −1, −1, blank, blank), Desafio d4 (`D`: Falha on every face) and a d20 Gênese
 *  (`G`: blanks); Sucesso and Falha cancel each other, Vantagem stands alone.
 *
 *  Example: `new CustomCatalogReaderFake(vharnDiceCatalog())` */
export function vharnDiceCatalog(): TableDiceCatalog {
  const falha = faceOf('F', [{ symbols: [{ symbolId: FALHA_ID, count: 1 }], value: null }]);
  return {
    dice: [
      customDiePo({ id: LORK_ID, code: 'L8', name: 'Lork', shape: 'd8', faces: lorkFaces() }),
      customDiePo(),
      customDiePo({
        id: DESAFIO_ID,
        code: 'D',
        name: 'Desafio',
        shape: 'd4',
        faces: [falha, falha, falha, falha],
      }),
      customDiePo({
        id: GENESE_ID,
        code: 'G',
        name: 'Gênese',
        shape: 'd20',
        faces: Array(20).fill(faceOf('')),
      }),
    ],
    symbols: [
      customDieSymbolPo({ cancelsSymbolId: FALHA_ID }),
      customDieSymbolPo({
        id: FALHA_ID,
        name: 'Falha',
        color: 'ember',
        cancelsSymbolId: SUCESSO_ID,
      }),
      customDieSymbolPo({ id: VANTAGEM_ID, name: 'Vantagem', color: 'moss' }),
    ],
  };
}

/** The table's custom dice and symbols in memory, by campaign; `asked` keeps each read
 *  (`dice:<campaignId>`, `symbols:<campaignId>`).
 *
 *  Example: `new CustomCatalogReaderFake(vharnDiceCatalog()).listOf(VHARN_ID)` */
export class CustomCatalogReaderFake implements DiceCustomCatalogPort {
  readonly asked: string[] = [];

  constructor(private readonly catalog: TableDiceCatalog = { dice: [], symbols: [] }) {}

  async listOf(campaignId: string): Promise<CustomDiePo[]> {
    this.asked.push(`dice:${campaignId}`);
    return this.catalog.dice.filter((die) => die.campaignId === campaignId);
  }

  async symbolsOf(campaignId: string): Promise<CustomDieSymbolPo[]> {
    this.asked.push(`symbols:${campaignId}`);
    return this.catalog.symbols.filter((symbol) => symbol.campaignId === campaignId);
  }
}

// ---------------------------------------------------------------------------------------------
// Roll service harness
// ---------------------------------------------------------------------------------------------

export const ROLL_ID = '6a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
export const DICE_TEXTURE_ID = '2b3c4d5e-6f70-4812-9a3b-4c5d6e7f8091';
const DICE_NOW = new Date('2026-10-25T12:00:00Z');
const DICE_ACTION_ID = '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a';

export type DiceServiceHarness = Readonly<{
  service: DiceService;
  physics: DicePhysicsFake;
  random: DiceRandomFake;
  publisher: DicePublisherFake;
  tables: TableOwnerPlansFake;
  stats: DiceStatsFake;
  catalog: CustomCatalogReaderFake;
  /** The mixed-face choices, sharing the roll service's memory and clock. */
  choices: DiceChoiceService;
  clock: ClockFake;
}>;

/** A `DiceService` at Vharn (Ana master, Bia player with a rose look, Duda spectator) at 12:00,
 *  holding its mixed faces in the `choices` of the harness, with the physics landing `physicsValues`, crypto drawing `faces` and the table's `catalog`.
 *
 *  Example: `const { service, publisher } = diceServiceHarness([17])` */
export function diceServiceHarness(
  physicsValues: number[] = [],
  faces: number[] = [],
  catalog: TableDiceCatalog = { dice: [], symbols: [] },
): DiceServiceHarness {
  const members = new MembershipReadsFake([
    campaignMemberPo({ userId: ANA_ID, role: 'master' }),
    campaignMemberPo({ userId: BIA_ID, role: 'player' }),
    campaignMemberPo({ userId: DUDA_ID, role: 'spectator' }),
  ]);
  const profiles = new ProfilesDaoFake([
    profileRow(),
    profileRow({
      id: BIA_ID,
      color: 'rose',
      diceTextureId: DICE_TEXTURE_ID,
      diceNumberColor: '#fafafa',
    }),
  ]);
  const publisher = new DicePublisherFake();
  const parts = {
    physics: new DicePhysicsFake(physicsValues),
    random: new DiceRandomFake(faces),
    publisher,
    tables: new TableOwnerPlansFake(),
    stats: new DiceStatsFake(publisher.journal),
    catalog: new CustomCatalogReaderFake(catalog),
  };
  const clock = new ClockFake(new Date(DICE_NOW));
  const pending = new PendingChoicesBo();
  const choices = new DiceChoiceService({ members, publisher, clock, pending });
  const deps = {
    ...parts,
    members,
    profiles,
    customDice: parts.catalog,
    choices,
    clock,
    newId: () => ROLL_ID,
  };
  return { ...parts, choices, clock, service: new DiceService(deps) };
}

/** A public `dice:roll` at Vharn of one piece per expression, from a 16:9 window.
 *
 *  Example: `await service.roll(BIA_ID, diceRollOf(['1d20+5'], { label: 'Acerto' }))` */
export function diceRollOf(
  expressions: string[],
  overrides: Partial<DiceRollCommandDto> = {},
): DiceRollCommandDto {
  return {
    actionId: DICE_ACTION_ID,
    campaignId: VHARN_ID,
    label: null,
    parts: expressions.map((expression) => ({ label: null, expression })),
    visibility: 'public',
    aspect: 16 / 9,
    ...overrides,
  };
}
