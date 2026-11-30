import { describe, expect, it } from 'vitest';
import {
  createSavedRollFolderRequestDto,
  createSavedRollRequestDto,
  savedRollDto,
  savedRollFolderDto,
  savedRollNameKey,
  updateSavedRollFolderRequestDto,
  updateSavedRollRequestDto,
} from '../../src/dice/saved-roll.dto';

const VHARN_ID = '3b1e9a52-6c4d-4f8a-9e2b-1a7c5d3f8e10';
const ATTACK = { label: null, expression: '1d20+5' };

function issuesOf(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe('savedRollNameKey', () => {
  it('drops case, accents and outer spaces: " Bênção " and "bencao" are the same name', () => {
    expect(savedRollNameKey(' Bênção ')).toBe('bencao');
  });

  it('"Acerto" and "ACÉRTO" share the key', () => {
    expect(savedRollNameKey('ACÉRTO')).toBe(savedRollNameKey('Acerto'));
  });
});

describe('createSavedRollRequestDto', () => {
  it('trims the name and every expression', () => {
    const parsed = createSavedRollRequestDto.parse({
      name: '  Acerto ',
      parts: [{ label: '  Espada ', expression: ' 1d20+5 ' }],
    });

    expect(parsed).toEqual({ name: 'Acerto', parts: [{ label: 'Espada', expression: '1d20+5' }] });
  });

  it('a name of 40 characters and 10 parts are accepted', () => {
    const body = { name: 'x'.repeat(40), parts: Array.from({ length: 10 }, () => ATTACK) };

    expect(createSavedRollRequestDto.safeParse(body).success).toBe(true);
  });

  it.each(['', '  ', 'x'.repeat(41)])('the name %j is refused', (name) => {
    expect(createSavedRollRequestDto.safeParse({ name, parts: [ATTACK] }).success).toBe(false);
  });

  it('no part and 11 parts are refused', () => {
    const eleven = Array.from({ length: 11 }, () => ATTACK);

    expect(createSavedRollRequestDto.safeParse({ name: 'A', parts: [] }).success).toBe(false);
    expect(createSavedRollRequestDto.safeParse({ name: 'A', parts: eleven }).success).toBe(false);
  });

  it('a campaignId in the body is refused (strict: the table comes from the route)', () => {
    const body = { name: 'Acerto', parts: [ATTACK], campaignId: VHARN_ID };

    expect(createSavedRollRequestDto.safeParse(body).success).toBe(false);
  });
});

describe('updateSavedRollRequestDto', () => {
  it('an empty body is refused naming the keys it expects', () => {
    const result = updateSavedRollRequestDto.safeParse({});

    expect(issuesOf(result)).toEqual([
      'changes is empty; expected at least one of name, folderId, parts',
    ]);
  });

  it('only the parts are accepted', () => {
    expect(updateSavedRollRequestDto.parse({ parts: [ATTACK] })).toEqual({ parts: [ATTACK] });
  });

  it('a name of spaces is refused', () => {
    expect(updateSavedRollRequestDto.safeParse({ name: '  ' }).success).toBe(false);
  });

  it('a campaignId in the body is refused', () => {
    const body = { name: 'Acerto', campaignId: VHARN_ID };

    expect(updateSavedRollRequestDto.safeParse(body).success).toBe(false);
  });
});

describe('savedRollDto', () => {
  const acerto = {
    id: VHARN_ID,
    name: 'Acerto',
    folderId: null,
    parts: [ATTACK],
    planLocked: true,
  };

  it('a roll past the table plan comes with planLocked, and one without the key is refused', () => {
    const withoutLock: Record<string, unknown> = { ...acerto };
    delete withoutLock.planLocked;

    expect(savedRollDto.parse(acerto).planLocked).toBe(true);
    expect(savedRollDto.safeParse(withoutLock).success).toBe(false);
  });
});

describe('saved roll folders', () => {
  const RACA_ID = '6f2c1d4e-8a7b-4c3d-9e1f-2a3b4c5d6e7f';

  it('a folder says its parent, null at the root, and refuses one without it', () => {
    const folder = { id: RACA_ID, name: 'Raça', parentId: null };
    expect(savedRollFolderDto.parse(folder)).toEqual(folder);
    expect(savedRollFolderDto.safeParse({ id: RACA_ID, name: 'Raça' }).success).toBe(false);
  });

  it('a new folder goes to the root without parentId and under a folder with it', () => {
    expect(createSavedRollFolderRequestDto.parse({ name: ' Elfo ' })).toEqual({ name: 'Elfo' });
    const nested = createSavedRollFolderRequestDto.parse({ name: 'Elfo', parentId: RACA_ID });
    expect(nested.parentId).toBe(RACA_ID);
  });

  it('a malformed parent is refused', () => {
    const body = { name: 'Elfo', parentId: 'raca' };
    expect(createSavedRollFolderRequestDto.safeParse(body).success).toBe(false);
  });

  it('the edit takes a rename, a move to the root, or both', () => {
    expect(updateSavedRollFolderRequestDto.parse({ parentId: null })).toEqual({ parentId: null });
    const both = { name: 'Elfos', parentId: RACA_ID };
    expect(updateSavedRollFolderRequestDto.parse(both)).toEqual(both);
  });

  it('an empty edit names what it expected', () => {
    expect(issuesOf(updateSavedRollFolderRequestDto.safeParse({}))).toEqual([
      'changes is empty; expected at least one of name, parentId',
    ]);
  });
});
