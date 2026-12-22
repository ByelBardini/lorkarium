import type { BoardStateDto, TokenDto } from '@lorkarium/contracts';
import type { StoreApi } from 'zustand/vanilla';
import {
  createBoardInteractionStore,
  type BoardInteractionStore,
} from '@/stores/board-interaction-store';
import { createBoardStore, type BoardStore } from '@/stores/board-store';
import type { BoardEvent } from '@/services/board-events';
import { VHARN } from './campaigns-api-fake';
import { InteractionClockFake } from './interaction-clock-fake';
import { towerStairs } from './portal-fixtures';
import { TableBoardCommandsFake } from './table-board-commands-fake';
import {
  BIA_AT_TABLE,
  KAEL_ID,
  LYRA_ID,
  VHARN_GRID,
  eventAt,
  kael,
  lyra,
  vharnBoard,
} from './table-session-fixtures';

export const BRAM_ID = '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f';

/** Bram, Bia's too, at (4, 5): below and beside the A of the "Escada da torre".
 *
 *  Example: `new PortalTable({ tokens: [lyra(), bram()] })` */
export function bram(overrides: Partial<TokenDto> = {}): TokenDto {
  return lyra({ id: BRAM_ID, name: 'Bram', initials: 'BR', col: 4, row: 5, ...overrides });
}

type Placement = Readonly<{ tokenId: string; col: number; row: number }>;
type SentEvent = Parameters<typeof eventAt>[1];

/** Bia's board of VHARN with the "Escada da torre" (A 2×1 at (5, 4), B at (12, 8)), Lyra at
 *  (4, 4), Kael at (4, 3) and Bram at (4, 5), and her side of it. A confirmed command changes the
 *  board before its ok, as the server does.
 *
 *  Example: `const table = new PortalTable(); await table.walk(LYRA_ID, 5, 4)` */
export class PortalTable {
  readonly commands = new TableBoardCommandsFake();
  readonly board: StoreApi<BoardStore> = createBoardStore(VHARN.id, () => undefined);
  readonly interaction: StoreApi<BoardInteractionStore>;

  constructor(overrides: Partial<BoardStateDto> = {}) {
    this.show(overrides);
    this.interaction = createBoardInteractionStore({
      scopeOf: () => VHARN_GRID,
      commands: this.commands,
      describeRefusal: (failure) => `recusado: ${String(failure)}`,
      clock: new InteractionClockFake(),
      tokenCellOf: (tokenId) => this.tokenOf(tokenId),
    });
  }

  /** A whole snapshot: opening the grid, reconnecting, or the group taken to another one. */
  show(overrides: Partial<BoardStateDto> = {}): void {
    const state = vharnBoard({
      viewer: { userId: BIA_AT_TABLE.userId, role: 'player' },
      tokens: [lyra({ col: 4, row: 4 }), kael({ col: 4, row: 3 }), bram()],
      portals: [towerStairs()],
      ...overrides,
    });
    this.board.getState().apply({ kind: 'board', state });
  }

  /** The next event of the grid, from anyone. */
  receive(event: SentEvent): void {
    const version = (this.board.getState().board?.version ?? 0) + 1;
    const next: BoardEvent = eventAt(version, event);
    this.board.getState().apply({ kind: 'boardEvent', event: next });
  }

  /** One arrow step (or a jump) of this viewer, confirmed. */
  walk(tokenId: string, col: number, row: number): Promise<void> {
    return this.confirm([{ tokenId, col, row }], () =>
      this.interaction.getState().moveToken(tokenId, { col, row }),
    );
  }

  /** A group moved by the arrows, confirmed. */
  walkTogether(moves: readonly Placement[]): Promise<void> {
    return this.confirm(moves, () => this.interaction.getState().moveTokens(moves));
  }

  /** `send` with the event of the moves arriving before its ok. */
  async confirm(moves: readonly Placement[], send: () => Promise<void>): Promise<void> {
    this.commands.hold();
    const sent = send();
    await Promise.resolve();
    this.receive({ type: 'tokensMoved', payload: { moves: [...moves] } });
    this.commands.release();
    await sent;
  }

  tokenOf(tokenId: string): TokenDto | null {
    return this.board.getState().board?.tokens.find(({ id }) => id === tokenId) ?? null;
  }

  /** What `portal:cross` carried, in order. */
  crossings(): unknown[] {
    return this.commands.sentAs('crossPortal').map(({ fields }) => fields);
  }
}

/** Lyra on the left cell of the A, Kael on the right one and Bram beside them, off it. */
export const THREE_STEPS: readonly Placement[] = [
  { tokenId: BRAM_ID, col: 5, row: 6 },
  { tokenId: LYRA_ID, col: 5, row: 4 },
  { tokenId: KAEL_ID, col: 6, row: 4 },
];
