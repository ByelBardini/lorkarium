import { describe, expect, it } from 'vitest';
import { DICE_ROLL_LABEL_MAX_LENGTH } from '@lorkarium/contracts';
import {
  ROLL_COMMENT_MAX_LENGTH,
  isRollCommentTooLong,
  rollCommentStartOf,
  splitRollComment,
} from '@/lib/roll-comment';

describe('splitRollComment', () => {
  it('the first : splits the formula from the comment', () => {
    expect(splitRollComment('1d20+5:iniciativa do joão')).toEqual({
      expression: '1d20+5',
      comment: 'iniciativa do joão',
    });
  });

  it('# splits too, with the spaces around both sides trimmed', () => {
    expect(splitRollComment(' 1d20 # ataque ')).toEqual({ expression: '1d20', comment: 'ataque' });
  });

  it('only the first separator splits: the rest stays in the comment', () => {
    expect(splitRollComment('1d20:a:b#c')).toEqual({ expression: '1d20', comment: 'a:b#c' });
  });

  it('a # before a : wins as the first one', () => {
    expect(splitRollComment('2d6#fogo: forte')).toEqual({
      expression: '2d6',
      comment: 'fogo: forte',
    });
  });

  it.each(['1d20:', '1d20 #   '])('an empty comment (%j) is null', (text) => {
    expect(splitRollComment(text)).toEqual({ expression: '1d20', comment: null });
  });

  it('without a separator the whole text is the formula, trimmed', () => {
    expect(splitRollComment(' 1d20+5 ')).toEqual({ expression: '1d20+5', comment: null });
  });

  it('a comment alone leaves the formula empty', () => {
    expect(splitRollComment(':ataque')).toEqual({ expression: '', comment: 'ataque' });
  });
});

describe('rollCommentStartOf', () => {
  it('is the index of the first separator', () => {
    expect(rollCommentStartOf('1d20 # a:b')).toBe(5);
  });

  it('is -1 without one', () => {
    expect(rollCommentStartOf('1d20+5')).toBe(-1);
  });
});

describe('isRollCommentTooLong', () => {
  it('the limit is the roll label’s, from the contract', () => {
    expect(ROLL_COMMENT_MAX_LENGTH).toBe(DICE_ROLL_LABEL_MAX_LENGTH);
  });

  it('40 characters fit', () => {
    expect(isRollCommentTooLong('a'.repeat(40))).toBe(false);
  });

  it('41 characters do not', () => {
    expect(isRollCommentTooLong('a'.repeat(41))).toBe(true);
  });

  it('no comment is never too long', () => {
    expect(isRollCommentTooLong(null)).toBe(false);
  });
});
