import { describe, expect, it } from 'vitest';
import { SHEET_NAME_MAX_LENGTH } from '@lorkarium/contracts';
import {
  defaultSheetName,
  sheetAudienceLabel,
  sheetCommandFailureMessage,
  sheetHolderLabel,
  skippedBarsNotice,
  type SheetHolderNames,
} from '@/features/sheets/sheet-messages';

const NAMES: SheetHolderNames = {
  memberName: (userId) => (userId === 'bia' ? 'Bia' : null),
  characterName: (userId) => (userId === 'bia' ? 'Lyra' : null),
  tokenName: (tokenId) => (tokenId === 'goblin' ? 'Goblin' : null),
};

describe('sheet messages', () => {
  it('names a sheet made from a menu "<template> · <holder>"', () => {
    expect(defaultSheetName('Ficha Tormenta', 'Goblin')).toBe('Ficha Tormenta · Goblin');
  });

  it('cuts a default name at the sheet name limit, with "…"', () => {
    const name = defaultSheetName('M'.repeat(50), 'Personagem comprido');
    expect(name).toHaveLength(SHEET_NAME_MAX_LENGTH);
    expect(name.endsWith('…')).toBe(true);
    expect(defaultSheetName('M'.repeat(51), 'Goblin')).toBe(`${'M'.repeat(51)} · Goblin`);
  });

  it.each([
    [{ tokenId: null, memberId: null }, 'Ficha · sem dono'],
    [{ tokenId: null, memberId: 'bia' }, 'Ficha · de Bia (Lyra)'],
    [{ tokenId: null, memberId: 'caio' }, 'Ficha · de um jogador'],
    [{ tokenId: 'goblin', memberId: null }, 'Ficha · token Goblin'],
    [{ tokenId: 'lost', memberId: null }, 'Ficha · num token'],
  ])('says who holds %o: %s', (sheet, label) => {
    expect(sheetHolderLabel(sheet, NAMES)).toBe(label);
  });

  it.each([
    [{ tokenId: null, memberId: null, visibility: 'controllers' }, 'Só mestres'],
    [{ tokenId: null, memberId: null, visibility: 'table' }, 'A mesa toda (só leitura)'],
    [{ tokenId: null, memberId: 'bia', visibility: 'controllers' }, 'Só quem controla'],
    [{ tokenId: 'goblin', memberId: null, visibility: 'table' }, 'A mesa toda (só leitura)'],
  ] as const)('says who reads %o: %s', (sheet, label) => {
    expect(sheetAudienceLabel(sheet)).toBe(label);
  });

  it('a member without a character name is said by the nick alone', () => {
    const names = { ...NAMES, characterName: () => null };
    expect(sheetHolderLabel({ tokenId: null, memberId: 'bia' }, names)).toBe('Ficha · de Bia');
  });

  it('words a refusal by its kind, else by the action', () => {
    expect(sheetCommandFailureMessage('Dar', { kind: 'member_not_found' })).toBe(
      'Esse jogador não está mais na mesa.',
    );
    expect(sheetCommandFailureMessage('Dar', { kind: 'unexpected' })).toBe(
      'Dar a ficha não deu certo. Tente de novo.',
    );
  });
});

describe('the bars a given sheet could not add', () => {
  it('says the sheet was given and which bars did not fit, with the cap', () => {
    expect(skippedBarsNotice(['ES'])).toBe(
      'A ficha foi dada. Não couberam: ES (limite de 8 barras).',
    );
  });

  it('lists several in the order of the template', () => {
    expect(skippedBarsNotice(['MP', 'EF', 'ES'])).toBe(
      'A ficha foi dada. Não couberam: MP, EF, ES (limite de 8 barras).',
    );
  });

  it('says nothing when every bar fit', () => {
    expect(skippedBarsNotice([])).toBeNull();
  });
});
