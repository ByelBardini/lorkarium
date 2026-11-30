import type { SavedRollFolderDto } from '@lorkarium/contracts';
import { describe, expect, it } from 'vitest';
import { folderChoicesOf, savedRollShelvesOf } from '@/features/dice/saved-roll-shelves';
import { canDropSavedRoll } from '@/features/dice/use-saved-roll-drag';
import { ACERTO, BENCAO } from '../../support/dice-fixtures';

const folder = (id: string, parentId: string | null): SavedRollFolderDto => ({
  id,
  name: id,
  parentId,
});
// Raça > Elfo > Alto; Original at the root.
const FOLDERS = [
  folder('raca', null),
  folder('original', null),
  folder('elfo', 'raca'),
  folder('alto', 'elfo'),
];

describe('savedRollShelvesOf', () => {
  it('nests the folders by parent, each with its depth', () => {
    const { roots } = savedRollShelvesOf(FOLDERS, []);

    expect(roots.map(({ folder: { id }, depth }) => [id, depth])).toEqual([
      ['raca', 1],
      ['original', 1],
    ]);
    expect(roots[0]?.children[0]?.children[0]).toMatchObject({ folder: { id: 'alto' }, depth: 3 });
  });

  it('a folder counts the rolls of every subfolder', () => {
    const rolls = [
      { ...ACERTO, folderId: 'alto' },
      { ...BENCAO, folderId: 'raca' },
    ];

    const { roots } = savedRollShelvesOf(FOLDERS, rolls);

    expect(roots[0]?.rollCount).toBe(2);
    expect(roots[0]?.rolls).toEqual([{ ...BENCAO, folderId: 'raca' }]);
  });

  it('a roll or a folder whose folder is not listed stays at the root', () => {
    const { roots, loose } = savedRollShelvesOf(
      [folder('orfa', 'sumida')],
      [{ ...ACERTO, folderId: 'sumida' }],
    );

    expect(roots.map(({ folder: { id } }) => id)).toEqual(['orfa']);
    expect(loose).toEqual([{ ...ACERTO, folderId: 'sumida' }]);
  });
});

describe('folderChoicesOf', () => {
  it('lists a folder, then its subfolders, before the next root', () => {
    expect(folderChoicesOf(FOLDERS).map(({ folder: { id }, depth }) => `${id}:${depth}`)).toEqual([
      'raca:1',
      'elfo:2',
      'alto:3',
      'original:1',
    ]);
  });
});

describe('canDropSavedRoll', () => {
  it('a roll lands anywhere', () => {
    expect(canDropSavedRoll(FOLDERS, { kind: 'roll', id: ACERTO.id }, 'alto')).toBe(true);
  });

  it('a folder never lands inside its own subtree', () => {
    expect(canDropSavedRoll(FOLDERS, { kind: 'folder', id: 'raca' }, 'alto')).toBe(false);
    expect(canDropSavedRoll(FOLDERS, { kind: 'folder', id: 'raca' }, 'original')).toBe(true);
  });

  it('a folder whose subtree would pass five levels does not land', () => {
    const deep = [folder('n1', null), folder('n2', 'n1'), folder('n3', 'n2')];
    // Raça's three levels under n3 (level 3) would reach level 6.
    expect(canDropSavedRoll([...FOLDERS, ...deep], { kind: 'folder', id: 'raca' }, 'n3')).toBe(
      false,
    );
    expect(canDropSavedRoll([...FOLDERS, ...deep], { kind: 'folder', id: 'raca' }, 'n2')).toBe(
      true,
    );
  });
});
