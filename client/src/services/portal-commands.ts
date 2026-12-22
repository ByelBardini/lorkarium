import { BOARD_EVENTS, type PortalContentDto } from '@lorkarium/contracts';
import type { BoardCommandResult, BoardCommandSender, BoardScope } from './board-command-sender';

/** What the master sets on a pair: its name, its color and its two ends. */
export type PortalContent = PortalContentDto;

/** The portal commands of an open table (the pairs are the master's; whoever may move the tokens
 *  crosses); each answers with its ack, never throws.
 *
 *  Example: `await commands.crossPortal(scope, portalId, [kaelId])` */
export interface PortalCommands {
  /** The ok answers the new id in `createdIds`. */
  createPortal(
    scope: BoardScope,
    portal: PortalContent,
    hidden: boolean,
  ): Promise<BoardCommandResult>;
  /** `expect`: the content the pair must still have (undo). */
  updatePortal(
    scope: BoardScope,
    portalId: string,
    portal: PortalContent,
    expect?: PortalContent,
  ): Promise<BoardCommandResult>;
  setPortalHidden(
    scope: BoardScope,
    portalId: string,
    hidden: boolean,
  ): Promise<BoardCommandResult>;
  deletePortal(
    scope: BoardScope,
    portalId: string,
    expect?: PortalContent,
  ): Promise<BoardCommandResult>;
  /** Takes the tokens standing on one end out by the other, all or nothing. */
  crossPortal(
    scope: BoardScope,
    portalId: string,
    tokenIds: readonly string[],
  ): Promise<BoardCommandResult>;
}

/** `PortalCommands` over the board command sender; an absent `expect` sends no field.
 *
 *  Example: `new RealtimePortalCommands(sender).setPortalHidden(scope, portalId, true)` */
export class RealtimePortalCommands implements PortalCommands {
  constructor(private readonly sender: BoardCommandSender) {}

  createPortal(
    scope: BoardScope,
    portal: PortalContent,
    hidden: boolean,
  ): Promise<BoardCommandResult> {
    return this.sender.send(BOARD_EVENTS.createPortal, scope, {
      portal: portalContentOf(portal),
      hidden,
    });
  }

  updatePortal(
    scope: BoardScope,
    portalId: string,
    portal: PortalContent,
    expect?: PortalContent,
  ): Promise<BoardCommandResult> {
    return this.sender.send(BOARD_EVENTS.updatePortal, scope, {
      portalId,
      portal: portalContentOf(portal),
      ...(expect && { expect: portalContentOf(expect) }),
    });
  }

  setPortalHidden(
    scope: BoardScope,
    portalId: string,
    hidden: boolean,
  ): Promise<BoardCommandResult> {
    return this.sender.send(BOARD_EVENTS.setPortalHidden, scope, { portalId, hidden });
  }

  deletePortal(
    scope: BoardScope,
    portalId: string,
    expect?: PortalContent,
  ): Promise<BoardCommandResult> {
    return this.sender.send(BOARD_EVENTS.deletePortal, scope, {
      portalId,
      ...(expect && { expect: portalContentOf(expect) }),
    });
  }

  crossPortal(
    scope: BoardScope,
    portalId: string,
    tokenIds: readonly string[],
  ): Promise<BoardCommandResult> {
    return this.sender.send(BOARD_EVENTS.crossPortal, scope, {
      portalId,
      tokenIds: [...tokenIds],
    });
  }
}

/** Only what the master sets on the pair: a confirmed one fits the type too, but the DTO is strict
 *  and its `id` and `hidden` stay out.
 *
 *  Example: `portalContentOf(board.portals[0])` */
export function portalContentOf({ name, color, a, b }: PortalContent): PortalContent {
  return { name, color, a, b };
}
