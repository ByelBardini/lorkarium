import { describe, expect, it } from 'vitest';
import {
  EMPTY_TRAY,
  EMPTY_TRAY_CHOICE,
  addCustomDie,
  addCustomDieByCode,
  addDie,
  addModifier,
  appliedModeOf,
  chooseMode,
  clearTray,
  isTrayCommentTooLong,
  isTrayEmpty,
  isTrayRollable,
  removeCustomDie,
  removeDie,
  rollAspectOf,
  savedRollPartsOf,
  setLoose,
  toRollParts,
  trayAdvantageBlockOf,
  withTray,
  trayCustomCountsOf,
  trayDieCountsOf,
  trayLabelOf,
  trayModifierOf,
  trayProblemOf,
} from '@/lib/dice-tray';
import { customDieResolverOf } from '@lorkarium/game-core';
import { ACERTO } from '../support/dice-fixtures';
import { FATE } from '../support/custom-dice-fakes';

describe('addDie', () => {
  it('a d20 on an empty tray is a loose 1d20', () => {
    expect(addDie(EMPTY_TRAY, 20).loose).toBe('1d20');
  });

  it('a second d20 grows the same die to 2d20', () => {
    expect(addDie(addDie(EMPTY_TRAY, 20), 20).loose).toBe('2d20');
  });

  it('a d6 after 2d20 comes as a new die: 2d20+1d6', () => {
    const tray = addDie(addDie(addDie(EMPTY_TRAY, 20), 20), 6);
    expect(tray.loose).toBe('2d20+1d6');
  });

  it('a new die goes before the number: 1d20+5 with a d4 is 1d20+1d4+5', () => {
    expect(addDie(setLoose(EMPTY_TRAY, '1d20+5'), 4).loose).toBe('1d20+1d4+5');
  });

  it('a die with a modifier is not grown: 1d20kh1 with a d20 adds another 1d20', () => {
    expect(addDie(setLoose(EMPTY_TRAY, '2d20kh1'), 20).loose).toBe('2d20kh1+1d20');
  });

  it('an unreadable text gets the die appended as typed', () => {
    expect(addDie(setLoose(EMPTY_TRAY, '1d'), 6).loose).toBe('1d+1d6');
  });
});

describe('addModifier', () => {
  it('+1 twice is +2', () => {
    expect(addModifier(addModifier(EMPTY_TRAY, 1), 1).loose).toBe('+2');
  });

  it('+2 then -1 is +1', () => {
    const tray = addModifier(addModifier(addModifier(EMPTY_TRAY, 1), 1), -1);
    expect(tray.loose).toBe('+1');
  });

  it('sums to the dice: 1d20 and +1 five times is 1d20+5', () => {
    let tray = addDie(EMPTY_TRAY, 20);
    for (let step = 0; step < 5; step += 1) tray = addModifier(tray, 1);
    expect(tray.loose).toBe('1d20+5');
  });

  it('going back to zero drops the number', () => {
    expect(addModifier(setLoose(EMPTY_TRAY, '1d20+1'), -1).loose).toBe('1d20');
  });

  it('below zero is a subtraction: 1d20 and -1 is 1d20-1', () => {
    expect(addModifier(addDie(EMPTY_TRAY, 20), -1).loose).toBe('1d20-1');
  });
});

describe('addCustomDie', () => {
  it('a d7 after a d20 is +1d7', () => {
    expect(addCustomDie(addDie(EMPTY_TRAY, 20), 7).loose).toBe('1d20+1d7');
  });

  it.each([1, 1001, 2.5])('%s sides is a RangeError citing the value', (sides) => {
    expect(() => addCustomDie(EMPTY_TRAY, sides)).toThrow(`Custom die sides ${sides} is invalid`);
  });
});

describe('savedRollPartsOf', () => {
  it('a part without a label takes the saved roll’s name', () => {
    expect(savedRollPartsOf(ACERTO)).toEqual([{ label: 'Acerto', expression: '1d20+5' }]);
  });

  it('a part with its own label keeps it', () => {
    const combo = { ...ACERTO, name: 'Combo', parts: [{ label: 'Bênção', expression: '1d4' }] };
    expect(savedRollPartsOf(combo)).toEqual([{ label: 'Bênção', expression: '1d4' }]);
  });
});

describe('the tray’s shape', () => {
  it('the empty tray is an empty formula without pieces', () => {
    expect(EMPTY_TRAY).toEqual({ loose: '', pieces: [] });
  });
});

describe('toRollParts', () => {
  it('an empty tray has nothing to roll', () => {
    expect(toRollParts(EMPTY_TRAY, 'normal')).toBeNull();
    expect(isTrayEmpty(setLoose(EMPTY_TRAY, '   '))).toBe(true);
  });

  it('the formula is the one part, unlabeled', () => {
    expect(toRollParts(setLoose(EMPTY_TRAY, '2d6+1d4-1'), 'normal')).toEqual([
      { label: null, expression: '2d6+1d4-1' },
    ]);
  });

  it('advantage goes through withAdvantage on the first die: 1d20+5 → 2d20kh1+5', () => {
    expect(toRollParts(setLoose(EMPTY_TRAY, '1d20+5'), 'advantage')).toEqual([
      { label: null, expression: '2d20kh1+5' },
    ]);
  });

  it('disadvantage doubles only the first die: 1d4+1d20 → 2d4kl1+1d20', () => {
    expect(toRollParts(setLoose(EMPTY_TRAY, '1d4+1d20'), 'disadvantage')).toEqual([
      { label: null, expression: '2d4kl1+1d20' },
    ]);
  });
});

describe('trayProblemOf and trayAdvantageBlockOf', () => {
  it('"1d" is the game-core error about the sides', () => {
    expect(trayProblemOf(setLoose(EMPTY_TRAY, '1d'))?.message).toMatch(/number of sides/);
  });

  it('a readable tray has no problem', () => {
    expect(trayProblemOf(setLoose(EMPTY_TRAY, '4d6dl1'))).toBeNull();
  });

  it('a first die with a modifier blocks advantage', () => {
    expect(trayAdvantageBlockOf(setLoose(EMPTY_TRAY, '1d6!+1d20'))).toBe('modified');
  });

  it('only numbers have no die for advantage; empty too', () => {
    expect(trayAdvantageBlockOf(setLoose(EMPTY_TRAY, '+3'))).toBe('no-dice');
    expect(trayAdvantageBlockOf(EMPTY_TRAY)).toBe('no-dice');
  });

  it('an unreadable tray is blocked as unreadable, and 1d20 is free', () => {
    expect(trayAdvantageBlockOf(setLoose(EMPTY_TRAY, '1d'))).toBe('unreadable');
    expect(trayAdvantageBlockOf(setLoose(EMPTY_TRAY, '1d20'))).toBeNull();
  });
});

describe('appliedModeOf', () => {
  it('advantage chosen on a free tray applies', () => {
    const choice = {
      tray: setLoose(EMPTY_TRAY, '1d20'),
      mode: 'advantage',
      secret: false,
    } as const;
    expect(appliedModeOf(choice)).toBe('advantage');
  });

  it('advantage chosen on a blocked tray falls back to normal', () => {
    const choice = {
      tray: setLoose(EMPTY_TRAY, '1d20!'),
      mode: 'advantage',
      secret: false,
    } as const;
    expect(appliedModeOf(choice)).toBe('normal');
  });
});

describe('isTrayRollable', () => {
  it('a readable formula rolls; an empty tray and an unreadable one do not', () => {
    expect(isTrayRollable(setLoose(EMPTY_TRAY, '2d6+3'))).toBe(true);
    expect(isTrayRollable(EMPTY_TRAY)).toBe(false);
    expect(isTrayRollable(setLoose(EMPTY_TRAY, '2d6+'))).toBe(false);
  });
});

describe('trayDieCountsOf', () => {
  it('2d20+1d6+5 counts two d20 and one d6', () => {
    const counts = trayDieCountsOf(setLoose(EMPTY_TRAY, '2d20+1d6+5'));
    expect([...counts]).toEqual([
      [20, 2],
      [6, 1],
    ]);
  });

  it('the same sides twice add up: 1d20+1d20 is two d20', () => {
    expect(trayDieCountsOf(setLoose(EMPTY_TRAY, '1d20+1d20')).get(20)).toBe(2);
  });

  it('a die with a modifier is not a loose d20: 2d20kh1 counts nothing', () => {
    expect(trayDieCountsOf(setLoose(EMPTY_TRAY, '2d20kh1')).size).toBe(0);
  });

  it.each(['1d', ''])('"%s" (unreadable or empty) counts nothing', (loose) => {
    expect(trayDieCountsOf(setLoose(EMPTY_TRAY, loose)).size).toBe(0);
  });
});

describe('removeDie', () => {
  it('2d20 less one d20 is 1d20', () => {
    expect(removeDie(setLoose(EMPTY_TRAY, '2d20'), 20).loose).toBe('1d20');
  });

  it('the last d20 of 1d20+5 goes and the number stays as +5', () => {
    expect(removeDie(setLoose(EMPTY_TRAY, '1d20+5'), 20).loose).toBe('+5');
  });

  it('1d20+1d6 without the d20 is 1d6', () => {
    expect(removeDie(setLoose(EMPTY_TRAY, '1d20+1d6'), 20).loose).toBe('1d6');
  });

  it.each(['1d6', '1d', '2d20kh1'])('"%s" without a loose d20 is the same tray', (loose) => {
    const tray = setLoose(EMPTY_TRAY, loose);
    expect(removeDie(tray, 20)).toBe(tray);
  });
});

describe('trayModifierOf', () => {
  it('1d20+5-2 has a modifier of 3', () => {
    expect(trayModifierOf(setLoose(EMPTY_TRAY, '1d20+5-2'))).toBe(3);
  });

  it('no number is 0, an empty tray too', () => {
    expect(trayModifierOf(setLoose(EMPTY_TRAY, '2d6'))).toBe(0);
    expect(trayModifierOf(EMPTY_TRAY)).toBe(0);
  });

  it('an unreadable text has no modifier to read', () => {
    expect(trayModifierOf(setLoose(EMPTY_TRAY, '1d+'))).toBeNull();
  });
});

describe('clearTray', () => {
  it('empties the tray and puts Normal back; "Quem vê" stays', () => {
    const choice = {
      tray: setLoose(EMPTY_TRAY, '1d20'),
      mode: 'disadvantage',
      secret: true,
    } as const;
    expect(clearTray(choice)).toEqual({ tray: EMPTY_TRAY, mode: 'normal', secret: true });
  });
});

describe('withTray', () => {
  const chosen = { tray: setLoose(EMPTY_TRAY, '1d20'), mode: 'advantage', secret: true } as const;

  it('a tray that still has a die keeps the mode', () => {
    expect(withTray(chosen, setLoose(EMPTY_TRAY, '2d20')).mode).toBe('advantage');
  });

  it('a tray with no die left forgets the mode, or the next die would bring it back', () => {
    expect(withTray(chosen, EMPTY_TRAY)).toEqual({
      tray: EMPTY_TRAY,
      mode: 'normal',
      secret: true,
    });
    expect(withTray(chosen, setLoose(EMPTY_TRAY, '+5')).mode).toBe('normal');
  });

  it('a formula still being typed keeps the mode', () => {
    expect(withTray(chosen, setLoose(EMPTY_TRAY, '1d')).mode).toBe('advantage');
  });
});

describe('chooseMode', () => {
  const choiceOf = (loose: string) => ({ ...EMPTY_TRAY_CHOICE, tray: setLoose(EMPTY_TRAY, loose) });

  it('Vantagem on an empty tray puts 1d20 and chooses advantage', () => {
    const chosen = chooseMode(EMPTY_TRAY_CHOICE, 'advantage');
    expect(chosen.tray.loose).toBe('1d20');
    expect(chosen.mode).toBe('advantage');
  });

  it('Desvantagem on +5 puts the d20 before the number: 1d20+5', () => {
    const chosen = chooseMode(choiceOf('+5'), 'disadvantage');
    expect(chosen).toMatchObject({ tray: { loose: '1d20+5' }, mode: 'disadvantage' });
  });

  it('Vantagem with a d6 on the tray only chooses the mode', () => {
    expect(chooseMode(choiceOf('1d6'), 'advantage')).toMatchObject({
      tray: { loose: '1d6' },
      mode: 'advantage',
    });
  });

  it('Normal never touches the tray', () => {
    const choice = { ...EMPTY_TRAY_CHOICE, mode: 'advantage' } as const;
    expect(chooseMode(choice, 'normal')).toEqual({ ...choice, mode: 'normal' });
  });

  it('a blocked tray (1d6!) only takes the mode, and it still applies as normal', () => {
    const chosen = chooseMode(choiceOf('1d6!'), 'advantage');
    expect(chosen.tray.loose).toBe('1d6!');
    expect(appliedModeOf(chosen)).toBe('normal');
  });

  it('the secret choice stays', () => {
    const secret = { ...EMPTY_TRAY_CHOICE, secret: true };
    expect(chooseMode(secret, 'advantage').secret).toBe(true);
  });
});

describe('rollAspectOf', () => {
  it('a 1920 × 1080 window is 16:9', () => {
    expect(rollAspectOf({ width: 1920, height: 1080 })).toBeCloseTo(16 / 9);
  });

  it('a tall phone is held at 0.5 and a very wide window at 3', () => {
    expect(rollAspectOf({ width: 300, height: 1000 })).toBe(0.5);
    expect(rollAspectOf({ width: 4000, height: 1000 })).toBe(3);
  });

  it('a window without height falls back to 1', () => {
    expect(rollAspectOf({ width: 800, height: 0 })).toBe(1);
  });
});

describe('addModifier with a die of the table', () => {
  it('a modifier keeps the custom die: 2dF with +1 is 2dF+1 (regression: the custom term was dropped)', () => {
    expect(addModifier(setLoose(EMPTY_TRAY, '2dF'), 1).loose).toBe('2dF+1');
  });
});

describe('addCustomDieByCode', () => {
  it('a die of the table on an empty tray is 1dL8', () => {
    expect(addCustomDieByCode(EMPTY_TRAY, 'L8').loose).toBe('1dL8');
  });

  it('a second one grows it: 1dL8 → 2dL8, whatever the case written', () => {
    expect(addCustomDieByCode(setLoose(EMPTY_TRAY, '1dl8'), 'L8').loose).toBe('2dl8');
  });

  it('it comes before the numbers, beside the plain dice: 1d6+2 with dF is 1d6+1dF+2', () => {
    expect(addCustomDieByCode(setLoose(EMPTY_TRAY, '1d6+2'), 'F').loose).toBe('1d6+1dF+2');
  });

  it('an unreadable text gets it appended', () => {
    expect(addCustomDieByCode(setLoose(EMPTY_TRAY, '1d'), 'F').loose).toBe('1d+1dF');
  });
});

describe('removeCustomDie', () => {
  it('takes one off: 2dL8 → 1dL8, and the last one drops the term', () => {
    const two = setLoose(EMPTY_TRAY, '2dL8+1');
    expect(removeCustomDie(two, 'L8').loose).toBe('1dL8+1');
    expect(removeCustomDie(removeCustomDie(two, 'l8'), 'L8').loose).toBe('+1');
  });

  it('without that die, or unreadable, the same tray comes back', () => {
    const tray = setLoose(EMPTY_TRAY, '1dF');
    expect(removeCustomDie(tray, 'L8')).toBe(tray);
    const unreadable = setLoose(EMPTY_TRAY, '1dF+');
    expect(removeCustomDie(unreadable, 'F')).toBe(unreadable);
  });
});

describe('trayCustomCountsOf', () => {
  it('counts the loose custom dice by code in lower case: 2dL8+1dF+1dl8 → l8 3, f 1', () => {
    const counts = trayCustomCountsOf(setLoose(EMPTY_TRAY, '2dL8+1dF+1dl8+1d20'));
    expect([...counts]).toEqual([
      ['l8', 3],
      ['f', 1],
    ]);
  });

  it('an unreadable or empty text counts none', () => {
    expect(trayCustomCountsOf(setLoose(EMPTY_TRAY, '2dF+')).size).toBe(0);
    expect(trayCustomCountsOf(EMPTY_TRAY).size).toBe(0);
  });
});

describe('trayProblemOf with the table’s dice', () => {
  const resolve = customDieResolverOf([FATE]);

  it('a code the table lacks is the game-core’s error of that part and term', () => {
    const tray = setLoose(EMPTY_TRAY, '1d6+2dX');
    expect(trayProblemOf(tray, resolve)?.message).toBe(
      "Dice part 0 ('1d6+2dX'): Custom die 'X' does not exist at this table (term at position 4).",
    );
    expect(isTrayRollable(tray, resolve)).toBe(false);
  });

  it('a code the table has rolls, in any case', () => {
    const tray = setLoose(EMPTY_TRAY, '4df+1');
    expect(trayProblemOf(tray, resolve)).toBeNull();
    expect(isTrayRollable(tray, resolve)).toBe(true);
  });

  it('without the table’s dice (catalog not loaded) only the notation is read', () => {
    expect(trayProblemOf(setLoose(EMPTY_TRAY, '2dX'))).toBeNull();
  });
});

describe('the comment in the formula', () => {
  const ataque = setLoose(EMPTY_TRAY, '1d20:ataque');

  it('a click edits only the formula and keeps the comment at the end', () => {
    expect(addDie(ataque, 20).loose).toBe('2d20:ataque');
  });

  it('the comment keeps its separator and spaces as typed', () => {
    expect(addDie(setLoose(EMPTY_TRAY, '1d20 # ataque'), 6).loose).toBe('1d20+1d6 # ataque');
  });

  it('a die on a comment alone goes before it', () => {
    expect(addDie(setLoose(EMPTY_TRAY, ':ataque'), 20).loose).toBe('1d20:ataque');
  });

  it('removeDie, addModifier and the table’s dice keep the comment too', () => {
    expect(removeDie(setLoose(EMPTY_TRAY, '2d20+5:ataque'), 20).loose).toBe('1d20+5:ataque');
    expect(addModifier(ataque, 2).loose).toBe('1d20+2:ataque');
    expect(addCustomDieByCode(ataque, 'F').loose).toBe('1d20+1dF:ataque');
    expect(removeCustomDie(setLoose(EMPTY_TRAY, '1dF+1:x'), 'F').loose).toBe('+1:x');
  });

  it('the counts and the modifier read only the formula', () => {
    const tray = setLoose(EMPTY_TRAY, '2d20+1dF+5:ataque');
    expect(trayDieCountsOf(tray).get(20)).toBe(2);
    expect(trayCustomCountsOf(tray).get('f')).toBe(1);
    expect(trayModifierOf(tray)).toBe(5);
  });

  it('the formula rolls unlabeled; the comment is the roll’s label', () => {
    const tray = addDie(ataque, 20);
    expect(toRollParts(tray, 'normal')).toEqual([{ label: null, expression: '2d20' }]);
    expect(trayLabelOf(tray)).toBe('ataque');
  });

  it('without a comment (or an empty one) the label is null', () => {
    expect(trayLabelOf(setLoose(EMPTY_TRAY, '1d20'))).toBeNull();
    expect(trayLabelOf(setLoose(EMPTY_TRAY, '1d20:  '))).toBeNull();
  });

  it('advantage reads the formula: a d20 with a comment takes it', () => {
    expect(toRollParts(ataque, 'advantage')).toEqual([{ label: null, expression: '2d20kh1' }]);
    expect(trayAdvantageBlockOf(ataque)).toBeNull();
  });

  it('chooseMode on a comment alone puts the d20 before it', () => {
    const choice = { ...EMPTY_TRAY_CHOICE, tray: setLoose(EMPTY_TRAY, ':ataque') };
    expect(chooseMode(choice, 'advantage').tray.loose).toBe('1d20:ataque');
  });

  it('a comment alone has nothing to roll', () => {
    expect(isTrayEmpty(setLoose(EMPTY_TRAY, '# ataque'))).toBe(true);
  });

  it('an unreadable formula is the problem, not the comment', () => {
    expect(trayProblemOf(setLoose(EMPTY_TRAY, '1d:ataque'))?.message).toBe(
      trayProblemOf(setLoose(EMPTY_TRAY, '1d'))?.message,
    );
  });

  it('a comment of 40 characters rolls; one of 41 stops the roll', () => {
    const fits = setLoose(EMPTY_TRAY, `1d20:${'a'.repeat(40)}`);
    const long = setLoose(EMPTY_TRAY, `1d20:${'a'.repeat(41)}`);
    expect([isTrayCommentTooLong(fits), isTrayRollable(fits)]).toEqual([false, true]);
    expect([isTrayCommentTooLong(long), isTrayRollable(long)]).toEqual([true, false]);
    expect(trayProblemOf(long)).toBeNull();
  });
});
