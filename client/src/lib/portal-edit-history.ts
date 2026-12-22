import type { PortalContentDto } from '@lorkarium/contracts';

/** A pair of portals on the board as it was created: its id and everything to create it again. */
export type PlacedPortal = Readonly<{ id: string; portal: PortalContentDto; hidden: boolean }>;

/** The ops about portals, one pair each (its commands take one). Crossing is never one of them. */
export type PortalOp =
  | (Readonly<{ kind: 'portalAdded' }> & PlacedPortal)
  | (Readonly<{ kind: 'portalRemoved' }> & PlacedPortal)
  /** The whole content the pair had and the one it got. */
  | Readonly<{
      kind: 'portalChanged';
      id: string;
      from: PortalContentDto;
      to: PortalContentDto;
    }>;

/** Whether the op is about portals (the edit store hands those to `runPortalOp`).
 *
 *  Example: `if (isPortalOp(op)) return runPortalOp(op, scope, commands)` */
export function isPortalOp(op: Readonly<{ kind: string }>): op is PortalOp {
  return op.kind.startsWith('portal');
}

/** What undoes the op: creating and deleting a pair swap, a change goes back.
 *
 *  Example: `inversePortalOp({ kind: 'portalAdded', id, portal, hidden: false }).kind // 'portalRemoved'` */
export function inversePortalOp(op: PortalOp): PortalOp {
  switch (op.kind) {
    case 'portalAdded':
      return { ...op, kind: 'portalRemoved' };
    case 'portalRemoved':
      return { ...op, kind: 'portalAdded' };
    case 'portalChanged':
      return { ...op, from: op.to, to: op.from };
  }
}

/** The op about the pair by its new id, when undoing created it again.
 *
 *  Example: `remapPortalOp(op, (id) => mapping[id] ?? id)` */
export function remapPortalOp(op: PortalOp, idOf: (id: string) => string): PortalOp {
  return { ...op, id: idOf(op.id) };
}
