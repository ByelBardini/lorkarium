import { describe, expect, it } from 'vitest';
import { BOARD_EVENTS } from '../../src/board/board.dto';
import { restackTokensCommandDto, tokensRestackedDto } from '../../src/board/token-stack.dto';

const ID = '0a6f3a4e-1111-4c1a-9a51-0e8f6a2b7c01';
const command = {
  actionId: '0a6f3a4e-2222-4c1a-9a51-0e8f6a2b7c02',
  campaignId: '0a6f3a4e-3333-4c1a-9a51-0e8f6a2b7c03',
  tokenIds: [ID],
  move: 'front',
};
const idOf = (index: number): string =>
  `0a6f3a4e-4444-4c1a-9a51-${String(index).padStart(12, '0')}`;

describe('restackTokensCommandDto', () => {
  it.each(['front', 'back', 'up', 'down'])('accepts the move %s', (move) => {
    expect(restackTokensCommandDto.parse({ ...command, move })).toEqual({ ...command, move });
  });

  it.each([
    ['a forged userId', { userId: ID }],
    ['an unknown move', { move: 'sideways' }],
    ['no token', { tokenIds: [] }],
    ['65 tokens', { tokenIds: Array.from({ length: 65 }, (_, index) => idOf(index)) }],
    ['the same token twice', { tokenIds: [ID, ID] }],
    ['a forged stackOrder', { stackOrder: 9 }],
  ])('refuses %s', (_case, extra) => {
    expect(restackTokensCommandDto.safeParse({ ...command, ...extra }).success).toBe(false);
  });
});

describe('tokensRestackedDto', () => {
  const event = {
    campaignId: command.campaignId,
    sceneId: ID,
    version: 3,
    at: '2026-12-09T12:00:00.000Z',
    stacks: [{ tokenId: ID, stackOrder: 7 }],
  };

  it('accepts the changed tokens and an event with nothing changed', () => {
    expect(tokensRestackedDto.parse(event)).toEqual(event);
    expect(tokensRestackedDto.safeParse({ ...event, stacks: [] }).success).toBe(true);
  });

  it.each([0, 1.5])('refuses the stackOrder %s', (stackOrder) => {
    const stacks = [{ tokenId: ID, stackOrder }];
    expect(tokensRestackedDto.safeParse({ ...event, stacks }).success).toBe(false);
  });
});

describe('BOARD_EVENTS, token stacking', () => {
  it('names the command and the event', () => {
    expect([BOARD_EVENTS.restackTokens, BOARD_EVENTS.tokensRestacked]).toEqual([
      'token:restack',
      'token:restacked',
    ]);
  });
});
