import { describe, expect, it } from 'vitest';
import {
  documentIdOf,
  documentKey,
  imageIdOf,
  imageKey,
  libraryEntries,
  libraryTypeCounts,
  mapIdOf,
  mapKey,
  sheetIdOf,
  sheetKey,
  sheetTemplateIdOf,
} from '@/lib/library-entries';
import { masterLibrary } from '../support/library-fixtures';
import { libraryMapSummary } from '../support/library-map-fixtures';
import { lyraSummary, spareSummary } from '../support/sheet-fixtures';

const portrait = {
  id: 'portrait',
  name: 'Retrato',
  folderId: null,
  visibility: 'public' as const,
  asset: { id: 'asset', width: 100, height: 200, mimeType: 'image/png' as const },
  updatedAt: '2026-10-29T12:00:00.000Z',
};

describe('mixed library entries', () => {
  it('documents sharing an image id keep separate identities and filter independently', () => {
    const document = {
      id: portrait.id,
      name: 'Carta',
      folderId: null,
      visibility: 'private' as const,
      version: 0,
      updatedAt: portrait.updatedAt,
      canEdit: true,
      canManage: true,
      preview: { summary: null, imageAssetId: null },
    };
    const entries = libraryEntries(
      { ...masterLibrary(), images: [portrait], documents: [document] },
      'document',
    );
    expect(entries).toEqual([{ ...document, id: 'document:portrait', kind: 'document' }]);
    expect(documentIdOf(documentKey(document.id))).toBe(document.id);
    expect(imageIdOf(documentKey(document.id))).toBeNull();
  });
  it('images and grids sharing an id keep different tree identities', () => {
    const library = masterLibrary();
    const image = { ...portrait, id: library.scenes[0]!.id };
    const entries = libraryEntries({ ...library, images: [image] });
    expect(entries.map(({ id }) => id)).toContain(imageKey(image.id));
    expect(entries.map(({ id }) => id)).toContain(image.id);
    expect(imageIdOf(imageKey(image.id))).toBe(image.id);
  });
  it('image type filter removes grids while retaining the image folder', () => {
    const image = { ...portrait, folderId: 'folder' };
    expect(libraryEntries({ ...masterLibrary(), images: [image] }, 'image')).toEqual([
      { ...image, id: 'image:portrait', kind: 'image' },
    ]);
  });
  it('a map key reads back as a map and as nothing else', () => {
    expect(mapIdOf(mapKey('m1'))).toBe('m1');
    expect(imageIdOf(mapKey('m1'))).toBeNull();
    expect(sheetIdOf(mapKey('m1'))).toBeNull();
    expect(mapIdOf(imageKey('m1'))).toBeNull();
    expect(mapIdOf(null)).toBeNull();
  });
  it('the map filter keeps only maps, under their own tree identity', () => {
    const map = libraryMapSummary({ id: 'portrait' });
    const library = { ...masterLibrary(), images: [portrait], maps: [map] };
    expect(libraryEntries(library, 'map')).toEqual([{ ...map, id: 'map:portrait', kind: 'map' }]);
  });
  it('a map is one more item for "all" and none for the other filters', () => {
    const library = { ...masterLibrary(), maps: [libraryMapSummary({ id: 'm1' })] };
    expect(libraryEntries(library).map(({ id }) => id)).toContain(mapKey('m1'));
    expect(libraryEntries(library, 'grid').map(({ id }) => id)).not.toContain(mapKey('m1'));
  });
  it('a sheet key never reads as a template key, nor the other way round', () => {
    expect(sheetIdOf(sheetKey('s1'))).toBe('s1');
    expect(sheetTemplateIdOf(sheetKey('s1'))).toBeNull();
    expect(sheetIdOf('sheet-template:t1')).toBeNull();
  });
  it('the sheet filter keeps only sheets: public when the table reads them, held or not, the holder line given', () => {
    const table = lyraSummary({ visibility: 'table' });
    const nobodys = spareSummary({ visibility: 'table' });
    const mastersOnly = spareSummary({ id: 'm' });
    const sheets = [table, nobodys, lyraSummary({ id: 'c' }), mastersOnly];
    const entries = libraryEntries({ ...masterLibrary(), sheets }, 'sheet', (sheet) => {
      return `de ${sheet.name}`;
    });
    expect(entries.map((entry) => [entry.id, entry.visibility])).toEqual([
      [sheetKey(table.id), 'public'],
      [sheetKey(nobodys.id), 'public'],
      [sheetKey('c'), 'private'],
      [sheetKey('m'), 'private'],
    ]);
    expect(entries[0]).toMatchObject({ kind: 'sheet', holderLabel: 'de Lyra de Vharn' });
  });
});

describe('libraryTypeCounts', () => {
  it('counts each type the library holds and sums them under "all"', () => {
    const library = {
      ...masterLibrary(),
      images: [portrait],
      maps: [libraryMapSummary({ id: 'm1' }), libraryMapSummary({ id: 'm2' })],
      sheets: [lyraSummary()],
    };
    expect(libraryTypeCounts(library)).toEqual({
      all: 8,
      grid: 4,
      image: 1,
      map: 2,
      document: 0,
      'sheet-template': 0,
      sheet: 1,
    });
  });
  it('a list the server left out (a player gets no templates) counts as none', () => {
    const counts = libraryTypeCounts({ ...masterLibrary(), sheetTemplates: undefined });
    expect(counts['sheet-template']).toBe(0);
    expect(counts.all).toBe(4);
  });
});
