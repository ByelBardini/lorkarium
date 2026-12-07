import { describe, expect, it } from 'vitest';
import { nextChoiceCloseOf } from '@/features/dice/use-choice-expiry';
import type { DiceHistoryEntry } from '@/stores/dice-history-store';
import { lorkClosingIn } from '../../support/custom-roll-fixtures';
import { biaRolled, biaRolledSecretly, rollIdOf } from '../../support/dice-fixtures';

function rolled(event: ReturnType<typeof biaRolled>): DiceHistoryEntry {
  return { kind: 'rolled', event, receivedAtMs: 0, revealAtMs: 0 };
}

describe('nextChoiceCloseOf', () => {
  it('the soonest close among the open choices, on the wall clock', () => {
    const entries = [
      rolled(lorkClosingIn(9000, { rollId: rollIdOf(1) })),
      rolled(lorkClosingIn(4000, { rollId: rollIdOf(2) })),
      rolled(biaRolled({ rollId: rollIdOf(3) })),
    ];
    expect(nextChoiceCloseOf(entries)).toBe(4000);
  });

  it('a closed choice, a plain roll or a secret notice: none to close', () => {
    const secret: DiceHistoryEntry = {
      kind: 'secret',
      event: biaRolledSecretly(),
      receivedAtMs: 0,
      revealAtMs: 0,
    };
    const closed = rolled(lorkClosingIn(4000, { choice: null }));
    expect(nextChoiceCloseOf([closed, rolled(biaRolled()), secret])).toBeNull();
  });
});
