import { DICE_ROLL_LABEL_MAX_LENGTH } from '@lorkarium/contracts';

/** The comment becomes the roll's label, so it fits where the label fits. */
export const ROLL_COMMENT_MAX_LENGTH = DICE_ROLL_LABEL_MAX_LENGTH;

/** A typed roll split in two: the formula, and what it is for (`null` without one). */
export type RollComment = Readonly<{ expression: string; comment: string | null }>;

// Neither `:` nor `#` exists in the dice notation, so the first of them can only start a comment.
const COMMENT_SEPARATOR = /[:#]/u;

/** Splits a typed roll at its first `:` or `#`, both sides trimmed; an empty comment is `null`.
 *
 *  Example: `splitRollComment('1d20+5 # ataque') // { expression: '1d20+5', comment: 'ataque' }` */
export function splitRollComment(text: string): RollComment {
  const at = rollCommentStartOf(text);
  if (at === -1) return { expression: text.trim(), comment: null };
  const comment = text.slice(at + 1).trim();
  return { expression: text.slice(0, at).trim(), comment: comment === '' ? null : comment };
}

/** Where the comment starts (its separator), or -1 without one.
 *
 *  Example: `rollCommentStartOf('1d20:ataque') // 4` */
export function rollCommentStartOf(text: string): number {
  return text.search(COMMENT_SEPARATOR);
}

/** Whether the comment passes the roll label's limit (none never does).
 *
 *  Example: `isRollCommentTooLong('a'.repeat(41)) // true` */
export function isRollCommentTooLong(comment: string | null): boolean {
  return comment !== null && comment.length > ROLL_COMMENT_MAX_LENGTH;
}
