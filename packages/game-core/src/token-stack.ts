import { boxesOverlap } from './free-cells';
import type { TokenBox } from './token-resize';

/** A token as the stacking rule sees it: where it is now, its layer and its place in the pile. */
export type StackedToken = TokenBox & Readonly<{ id: string; layer: string; stackOrder: number }>;

export type StackMove = 'front' | 'back' | 'up' | 'down';

export type StackChange = Readonly<{ tokenId: string; stackOrder: number }>;

type Chosen = ReadonlySet<string>;

/** A pile is one layer from bottom to top. */
type Pile = readonly StackedToken[];

/** Who gets which `stackOrder` when the chosen tokens move. Each layer is its own pile and its
 *  tokens only swap the values they already had, so a token left out of `tokens` (one the viewer
 *  cannot see) neither moves nor counts. `up` and `down` pass the next token that overlaps a
 *  chosen one; the chosen keep their order between themselves. Only changed tokens come back.
 *
 *  Example: `restackedTokens(seenTokens, [mountId], 'back')` → `[{ tokenId: mountId, stackOrder: 3 }, …]` */
export function restackedTokens(
  tokens: readonly StackedToken[],
  ids: readonly string[],
  move: StackMove,
): StackChange[] {
  const chosen = chosenAmong(tokens, ids);
  return pilesOf(tokens).flatMap((pile) => changesIn(pile, restacked(pile, chosen, move)));
}

function chosenAmong(tokens: readonly StackedToken[], ids: readonly string[]): Chosen {
  const known = new Set(tokens.map(({ id }) => id));
  const unknown = ids.find((id) => !known.has(id));
  if (unknown === undefined) return new Set(ids);
  throw new RangeError(
    `Token "${unknown}" is not among the ${String(tokens.length)} tokens given: ` +
      'expected every chosen id to be the id of one of them.',
  );
}

function pilesOf(tokens: readonly StackedToken[]): Pile[] {
  const bottomToTop = [...tokens].sort((a, b) => a.stackOrder - b.stackOrder);
  const layers = new Set(bottomToTop.map(({ layer }) => layer));
  return [...layers].map((layer) => bottomToTop.filter((token) => token.layer === layer));
}

/** `back` and `down` are `front` and `up` seen from the other end of the pile. */
function restacked(pile: Pile, chosen: Chosen, move: StackMove): Pile {
  if (move === 'front') return toTop(pile, chosen);
  if (move === 'up') return oneUp(pile, chosen);
  const mirrored = restacked([...pile].reverse(), chosen, move === 'back' ? 'front' : 'up');
  return [...mirrored].reverse();
}

function toTop(pile: Pile, chosen: Chosen): Pile {
  return [...pile.filter(({ id }) => !chosen.has(id)), ...pile.filter(({ id }) => chosen.has(id))];
}

function oneUp(pile: Pile, chosen: Chosen): Pile {
  const at = pile.findIndex((token, index) => covers(token, pile.slice(0, index), chosen));
  const target = pile[at];
  if (!target) return pile;
  const under = pile.slice(0, at);
  return [
    ...under.filter(({ id }) => !chosen.has(id)),
    target,
    ...under.filter(({ id }) => chosen.has(id)),
    ...pile.slice(at + 1),
  ];
}

/** Whether `token` is one to pass: not chosen and over a chosen token that it overlaps. */
function covers(token: StackedToken, under: Pile, chosen: Chosen): boolean {
  if (chosen.has(token.id)) return false;
  return under.some((other) => chosen.has(other.id) && boxesOverlap(token, other));
}

/** The values stay where they are in the pile; the tokens move over them. */
function changesIn(before: Pile, after: Pile): StackChange[] {
  return before.flatMap(({ stackOrder }, index) => {
    const token = after[index];
    if (!token || token.stackOrder === stackOrder) return [];
    return [{ tokenId: token.id, stackOrder }];
  });
}
