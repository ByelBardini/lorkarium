import type { PortalOp } from '@/lib/portal-edit-history';
import type { BoardScope } from '@/services/board-command-sender';
import type { TableBoardCommands } from '@/services/table-board-commands';
import { createdIdsOf, type EditOpResult } from './effect-area-edit-ops';

/** One portal op as its command: creating answers the new id; deleting and changing send the
 *  content the pair must still have, so the server refuses (`stale_undo`) when someone changed it.
 *
 *  Example: `await runPortalOp(op, scope, commands)` */
export async function runPortalOp(
  op: PortalOp,
  scope: BoardScope,
  commands: TableBoardCommands,
): Promise<EditOpResult> {
  switch (op.kind) {
    case 'portalAdded':
      return createdIdsOf(await commands.createPortal(scope, op.portal, op.hidden), [op.id]);
    case 'portalRemoved':
      return createdIdsOf(await commands.deletePortal(scope, op.id, op.portal), []);
    case 'portalChanged':
      return createdIdsOf(await commands.updatePortal(scope, op.id, op.to, op.from), []);
  }
}
