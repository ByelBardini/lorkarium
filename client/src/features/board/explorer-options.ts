import type { SessionMemberDto } from '@lorkarium/contracts';

/** One player who has a memory of the grid, as "De quem" offers them. */
export type ExplorerOption = Readonly<{ userId: string; name: string }>;

const LEFT_THE_TABLE = 'Quem saiu da mesa';
const NAME_ORDER = new Intl.Collator('pt-BR');

/** The explorers of the grid (the keys of the explored memory) named by the roster, in name
 *  order; one who left the table keeps a memory, so stays under a name that says so.
 *
 *  Example: `explorersOf(board.getState().explored, presence.getState().members)` */
export function explorersOf(
  explored: ReadonlyMap<string, unknown>,
  members: readonly SessionMemberDto[],
): readonly ExplorerOption[] {
  const nameOf = new Map(members.map((member) => [member.userId, member.name]));
  return [...explored.keys()]
    .map((userId) => ({ userId, name: nameOf.get(userId) ?? LEFT_THE_TABLE }))
    .sort((a, b) => NAME_ORDER.compare(a.name, b.name));
}
