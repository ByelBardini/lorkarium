import { describe, expect, it } from 'vitest';
import { folderLevelOf, folderPlacementOf, type FolderLink } from '../src/folder-tree';

// Raça > Elfo > Alto-elfo; Original at the root.
const TREE: readonly FolderLink[] = [
  { id: 'raca', parentId: null },
  { id: 'elfo', parentId: 'raca' },
  { id: 'alto', parentId: 'elfo' },
  { id: 'original', parentId: null },
];

describe('folderLevelOf', () => {
  it('a root folder is level 1 and its grandchild level 3', () => {
    expect(folderLevelOf(TREE, 'raca')).toBe(1);
    expect(folderLevelOf(TREE, 'alto')).toBe(3);
  });

  it('the root itself and an unknown folder are level 0', () => {
    expect(folderLevelOf(TREE, null)).toBe(0);
    expect(folderLevelOf(TREE, 'sumida')).toBe(0);
  });

  it('a corrupt loop ends instead of hanging', () => {
    const loop = [
      { id: 'a', parentId: 'b' },
      { id: 'b', parentId: 'a' },
    ];
    expect(folderLevelOf(loop, 'a')).toBe(2);
  });
});

describe('folderPlacementOf', () => {
  it('a new folder fits at the root and under a folder short of the limit', () => {
    expect(folderPlacementOf(TREE, { folderId: null, parentId: null }, 5)).toBe('fits');
    expect(folderPlacementOf(TREE, { folderId: null, parentId: 'alto' }, 4)).toBe('fits');
  });

  it('a new folder under a folder at the last level is too deep', () => {
    expect(folderPlacementOf(TREE, { folderId: null, parentId: 'alto' }, 3)).toBe('tooDeep');
  });

  it('a folder never goes inside itself nor its own subtree', () => {
    expect(folderPlacementOf(TREE, { folderId: 'raca', parentId: 'raca' }, 5)).toBe('cycle');
    expect(folderPlacementOf(TREE, { folderId: 'raca', parentId: 'alto' }, 5)).toBe('cycle');
  });

  it('a moved folder counts its whole subtree against the limit', () => {
    // Original (1) + Raça's three levels = 4.
    expect(folderPlacementOf(TREE, { folderId: 'raca', parentId: 'original' }, 4)).toBe('fits');
    expect(folderPlacementOf(TREE, { folderId: 'raca', parentId: 'original' }, 3)).toBe('tooDeep');
  });

  it('a folder or a parent out of the tree is unknown', () => {
    expect(folderPlacementOf(TREE, { folderId: 'sumida', parentId: null }, 5)).toBe('unknown');
    expect(folderPlacementOf(TREE, { folderId: 'elfo', parentId: 'sumida' }, 5)).toBe('unknown');
  });

  it('moving a subfolder back to the root fits', () => {
    expect(folderPlacementOf(TREE, { folderId: 'elfo', parentId: null }, 2)).toBe('fits');
  });
});
