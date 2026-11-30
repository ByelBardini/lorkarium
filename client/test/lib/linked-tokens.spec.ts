import { describe, expect, it } from 'vitest';
import { boardWithTable, resolveLinkedTokens } from '@/lib/linked-tokens';
import { fireAura, goldAura } from '../support/aura-fixtures';
import {
  LYRA_CHARACTER_ID,
  kaelCharacter,
  linkedLyra,
  lyraCharacter,
} from '../support/character-fixtures';
import { LYRA_FORMS, WOLF_FORM_ID } from '../support/token-form-fixtures';
import {
  BIA_AT_TABLE,
  LYRA_ID,
  activeCondition,
  conditionDefinition,
  kael,
  vharnBoard,
} from '../support/table-session-fixtures';

const IMAGE_ID = '7f6e5d4c-3b2a-4f1e-8d9c-0b1a2c3d4e5f';
const TORCH = { bright: 4, dim: 4, color: 'torch' as const, angle: 360 };

describe('resolveLinkedTokens', () => {
  const character = lyraCharacter({
    name: 'Lyra Vandel',
    initials: 'LV',
    side: 'neutral',
    imageAssetId: IMAGE_ID,
    frame: 'round',
    defeated: true,
    conditions: [activeCondition()],
    controllerIds: [BIA_AT_TABLE.userId, 'c0ffee00-0000-4000-8000-000000000001'],
    canControl: false,
    // The size a new token gets: each token keeps its own.
    width: 2,
    height: 2,
  });

  it("a linked token wears its character's identity, look, bars, conditions and control", () => {
    const [token] = resolveLinkedTokens([linkedLyra()], [character]);
    expect(token).toMatchObject({
      name: 'Lyra Vandel',
      initials: 'LV',
      side: 'neutral',
      imageAssetId: IMAGE_ID,
      frame: 'round',
      defeated: true,
      bars: character.bars,
      conditions: character.conditions,
      controllerIds: character.controllerIds,
      canControl: false,
    });
  });

  // Regression (e6a5d36): a linked token kept its snapshot aura until the table was entered
  // again.
  it("a linked token wears its character's aura, and the character's new aura replaces the old one", () => {
    const own = linkedLyra({ aura: goldAura() });
    const [token] = resolveLinkedTokens([own], [lyraCharacter({ aura: fireAura({ radius: 3 }) })]);
    expect(token?.aura).toEqual(fireAura({ radius: 3 }));
  });

  // Regression: a linked token kept its snapshot framing after "Ajustar enquadramento…" (the
  // server writes it on the character and tells only `character:changed`).
  it("a linked token wears its character's framing, and the character's new framing replaces the old one", () => {
    const own = linkedLyra({ frame: 'round', framing: { x: 0.4, y: 0.3, zoom: 1.3 } });
    const framing = { x: 0.86, y: 0.1, zoom: 2.8 };
    const [token] = resolveLinkedTokens([own], [lyraCharacter({ frame: 'round', framing })]);
    expect(token?.framing).toEqual(framing);
  });

  it("a linked token loses its framing when its character's framing is cleared", () => {
    const own = linkedLyra({ framing: { x: 0.4, y: 0.3, zoom: 1.3 } });
    const [token] = resolveLinkedTokens([own], [lyraCharacter({ framing: null })]);
    expect(token?.framing).toBeNull();
  });

  it("a linked token loses its aura when its character's aura is taken away", () => {
    const [token] = resolveLinkedTokens([linkedLyra({ aura: goldAura() })], [lyraCharacter()]);
    expect(token?.aura).toBeNull();
  });

  it('keeps its own place, size, layer, facing, flips, form shown, sight and light', () => {
    const own = linkedLyra({
      col: 7,
      row: 2,
      layer: 'objects',
      facing: 90,
      flipX: true,
      activeFormId: WOLF_FORM_ID,
      light: TORCH,
      lightLit: false,
    });
    const sharing = { ...character, forms: [...LYRA_FORMS] };
    const [token] = resolveLinkedTokens([own], [sharing]);
    expect(token).toMatchObject({
      id: own.id,
      col: 7,
      row: 2,
      width: 1,
      height: 1,
      layer: 'objects',
      facing: 90,
      flipX: true,
      forms: LYRA_FORMS,
      activeFormId: WOLF_FORM_ID,
      sight: null,
      light: TORCH,
      lightLit: false,
      characterId: LYRA_CHARACTER_ID,
    });
  });

  // Regression: a form saved on a linked token stayed on that grid alone (2026-11-02).
  it('wears the forms of its character, whatever the snapshot of the grid brought', () => {
    const sharing = lyraCharacter({ forms: [...LYRA_FORMS] });
    const [token] = resolveLinkedTokens([linkedLyra({ forms: [] })], [sharing]);
    expect(token?.forms).toBe(sharing.forms);
  });

  it('a form its character dropped is shown no more', () => {
    const gone = linkedLyra({ activeFormId: WOLF_FORM_ID });
    const [token] = resolveLinkedTokens([gone], [lyraCharacter({ forms: [] })]);
    expect(token?.activeFormId).toBeNull();
  });

  it('who does not control the character keeps the form shown: their list is empty', () => {
    const others = lyraCharacter({ forms: [], canControl: false });
    const seen = linkedLyra({ activeFormId: WOLF_FORM_ID, canControl: false });
    const [token] = resolveLinkedTokens([seen], [others]);
    expect(token?.activeFormId).toBe(WOLF_FORM_ID);
  });

  it('a free token passes as it came, even with characters around', () => {
    const free = kael();
    expect(resolveLinkedTokens([free], [character])[0]).toBe(free);
  });

  it('a token of another character wears only that one', () => {
    const [token] = resolveLinkedTokens([linkedLyra()], [kaelCharacter(), character]);
    expect(token?.name).toBe('Lyra Vandel');
  });

  it('with the character unknown (still loading) the token is the one of the snapshot', () => {
    const tokens = [linkedLyra()];
    expect(resolveLinkedTokens(tokens, [])).toBe(tokens);
  });

  it('the same input gives back the same array, and nothing to change gives the input', () => {
    const tokens = [linkedLyra(), kael()];
    const characters = [character];
    const first = resolveLinkedTokens(tokens, characters);
    expect(resolveLinkedTokens(tokens, characters)).toBe(first);
    expect(first).not.toBe(tokens);
    expect(resolveLinkedTokens(first, characters)).toBe(first);
    expect(first[1]).toBe(tokens[1]);
  });

  it('a new characters array resolves again; the same character values keep the token', () => {
    const tokens = [linkedLyra()];
    const first = resolveLinkedTokens(tokens, [character]);
    expect(resolveLinkedTokens(first, [character])).toBe(first);
    const hurt = lyraCharacter({ bars: [] });
    expect(resolveLinkedTokens(tokens, [hurt])[0]?.bars).toBe(hurt.bars);
  });
});

describe('boardWithTable', () => {
  it('takes the defined conditions from the table stream and dresses the linked tokens in their characters', () => {
    const conditionDefinitions = [conditionDefinition()];
    const grid = vharnBoard({ tokens: [linkedLyra()] });
    const characters = [lyraCharacter()];
    const board = boardWithTable(grid, { characters, conditionDefinitions });
    expect(board.conditionDefinitions).toBe(conditionDefinitions);
    expect(board.tokens[0]?.bars[0]?.current).toBe(25);
    expect(board.version).toBe(grid.version);
    expect(boardWithTable(grid, { characters, conditionDefinitions })).toBe(board);
  });

  it('another characters array with the same list composes again', () => {
    const conditionDefinitions = [conditionDefinition()];
    const grid = vharnBoard({ tokens: [linkedLyra()] });
    const first = boardWithTable(grid, { characters: [lyraCharacter()], conditionDefinitions });
    const hurt = lyraCharacter({ bars: [] });
    const again = boardWithTable(grid, { characters: [hurt], conditionDefinitions });
    expect(again.tokens[0]?.bars).toEqual([]);
    expect(first.tokens[0]?.bars).toHaveLength(2);
  });

  it('a free token shows the edit of a definition the table stream already has', () => {
    const grid = vharnBoard({
      tokens: [kael({ conditions: [activeCondition()] })],
      conditionDefinitions: [conditionDefinition()],
    });
    const edited = conditionDefinition({ name: 'Nauseado', description: 'Desvantagem.' });
    const board = boardWithTable(grid, { characters: [], conditionDefinitions: [edited] });
    expect(board.tokens[0]?.conditions).toEqual([
      expect.objectContaining({
        name: 'Nauseado',
        description: 'Desvantagem.',
        remainingRounds: 2,
      }),
    ]);
  });

  it('a free token loses a condition the table stream deleted from the list', () => {
    const grid = vharnBoard({
      tokens: [kael({ conditions: [activeCondition()] })],
      conditionDefinitions: [conditionDefinition()],
    });
    const board = boardWithTable(grid, { characters: [], conditionDefinitions: [] });
    expect(board.tokens[0]?.conditions).toEqual([]);
  });

  it('a list that changes no token keeps the grid tokens array', () => {
    const grid = vharnBoard({
      tokens: [kael({ conditions: [activeCondition()] })],
      conditionDefinitions: [conditionDefinition()],
    });
    const links = { characters: [], conditionDefinitions: [conditionDefinition()] };
    expect(boardWithTable(grid, links).tokens).toBe(grid.tokens);
  });

  it('a free token clamps its stacks to the lower max the list has', () => {
    const grid = vharnBoard({
      tokens: [kael({ conditions: [activeCondition({ maxStacks: 5, stacks: 5 })] })],
      conditionDefinitions: [conditionDefinition({ maxStacks: 5 })],
    });
    const links = { characters: [], conditionDefinitions: [conditionDefinition({ maxStacks: 2 })] };
    expect(boardWithTable(grid, links).tokens[0]?.conditions).toEqual([
      expect.objectContaining({ maxStacks: 2, stacks: 2 }),
    ]);
  });

  it('before the table stream syncs (null) the board is the grid snapshot', () => {
    const grid = vharnBoard({ tokens: [linkedLyra()] });
    expect(boardWithTable(grid, null)).toBe(grid);
  });
});

describe('resolveLinkedTokens, the phase images of the character', () => {
  const HURT_ID = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';
  const PHASES = [{ upTo: 50, imageAssetId: HURT_ID }];

  it('a linked token takes the image the character worked out for it, and its phases', () => {
    const character = lyraCharacter({
      barPhases: PHASES,
      tokenPhaseImages: [{ tokenId: LYRA_ID, activeFormId: null, phaseImageAssetId: HURT_ID }],
    });

    const [resolved] = resolveLinkedTokens([linkedLyra()], [character]);

    expect(resolved?.phaseImageAssetId).toBe(HURT_ID);
    expect(resolved?.barPhases).toBe(character.barPhases);
  });

  it('an answer worked out for another form is left aside: the grid keeps its own image', () => {
    const character = lyraCharacter({
      forms: [...LYRA_FORMS],
      tokenPhaseImages: [{ tokenId: LYRA_ID, activeFormId: null, phaseImageAssetId: HURT_ID }],
    });
    const inWolf = linkedLyra({ activeFormId: WOLF_FORM_ID, phaseImageAssetId: null });

    const [resolved] = resolveLinkedTokens([inWolf], [character]);

    expect(resolved?.phaseImageAssetId).toBeNull();
  });

  it('a character with no answer for the token leaves the image of the grid', () => {
    const fromGrid = linkedLyra({ phaseImageAssetId: HURT_ID });

    const [resolved] = resolveLinkedTokens([fromGrid], [lyraCharacter()]);

    expect(resolved?.phaseImageAssetId).toBe(HURT_ID);
  });
});
