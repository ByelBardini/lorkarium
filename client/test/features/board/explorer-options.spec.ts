import { describe, expect, it } from 'vitest';
import { explorersOf } from '@/features/board/explorer-options';
import { BIA_ID, CAIO_ID } from '../../support/exploration-fixtures';
import { BIA_AT_TABLE, CAIO_AT_TABLE } from '../../support/table-session-fixtures';

const BIA_AND_CAIO = [
  { userId: BIA_ID, name: 'Bia' },
  { userId: CAIO_ID, name: 'Caio' },
];

describe('explorersOf', () => {
  it('names each explorer of the grid by the roster, in name order', () => {
    const explored = new Map([
      [CAIO_ID, null],
      [BIA_ID, null],
    ]);
    expect(explorersOf(explored, [CAIO_AT_TABLE, BIA_AT_TABLE])).toEqual(BIA_AND_CAIO);
  });

  it('leaves out who is at the table but explored nothing', () => {
    const explored = new Map([[BIA_ID, null]]);
    expect(explorersOf(explored, [BIA_AT_TABLE, CAIO_AT_TABLE])).toEqual([
      { userId: BIA_ID, name: 'Bia' },
    ]);
  });

  it('keeps an explorer who left the table, under a name that says so', () => {
    const explored = new Map([['0f0e0d0c-0b0a-4908-8706-050403020100', null]]);
    expect(explorersOf(explored, [BIA_AT_TABLE])).toEqual([
      { userId: '0f0e0d0c-0b0a-4908-8706-050403020100', name: 'Quem saiu da mesa' },
    ]);
  });
});
