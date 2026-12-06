import { describe, expect, it } from 'vitest';
import { movablePieceOf, moveIntentOf } from '@/features/library/library-move';
import { sceneKey } from '@/features/library/library-view';
import {
  documentKey,
  imageKey,
  mapKey,
  sheetKey,
  sheetTemplateKey,
  type MixedLibrary,
} from '@/lib/library-entries';
import { documentFixture } from '../../support/documents-fixtures';
import {
  ATO_1,
  CATACUMBAS,
  OSSUARIO,
  PORTRAIT,
  masterLibrary,
} from '../../support/library-fixtures';
import { libraryMapSummary } from '../../support/library-map-fixtures';
import { spareSummary } from '../../support/sheet-fixtures';
import { tormentaSummary } from '../../support/sheet-template-fixtures';

const CARTA = documentFixture({ name: 'Carta', folderId: ATO_1.id, version: 4 });
const MUNDO = libraryMapSummary({ folderId: ATO_1.id });
const TORMENTA = tormentaSummary({ folderId: ATO_1.id, version: 2 });
const RESERVA = spareSummary({ folderId: ATO_1.id });
const RETRATO = { ...PORTRAIT, folderId: ATO_1.id };

function library(overrides: Partial<MixedLibrary> = {}): MixedLibrary {
  return {
    ...masterLibrary(),
    images: [RETRATO],
    documents: [CARTA],
    maps: [MUNDO],
    sheetTemplates: [TORMENTA],
    sheets: [RESERVA],
    ...overrides,
  };
}

describe('movablePieceOf', () => {
  it('an image, a sheet and a folder are pieces with their kind, id, name and folder', () => {
    expect(movablePieceOf(library(), imageKey(RETRATO.id))).toEqual({
      kind: 'image',
      id: RETRATO.id,
      name: 'Retrato',
      folderId: ATO_1.id,
    });
    expect(movablePieceOf(library(), sheetKey(RESERVA.id))).toEqual({
      kind: 'sheet',
      id: RESERVA.id,
      name: 'Ficha reserva',
      folderId: ATO_1.id,
    });
    expect(movablePieceOf(library(), CATACUMBAS.id)).toEqual({
      kind: 'folder',
      id: CATACUMBAS.id,
      name: 'Catacumbas',
      folderId: ATO_1.id,
    });
  });

  it('a grid, a map, a template and a managed document are pieces too', () => {
    const kinds = [
      movablePieceOf(library(), sceneKey(OSSUARIO.id)),
      movablePieceOf(library(), mapKey(MUNDO.id)),
      movablePieceOf(library(), sheetTemplateKey(TORMENTA.id)),
      movablePieceOf(library(), documentKey(CARTA.id)),
    ].map((piece) => piece?.kind);
    expect(kinds).toEqual(['scene', 'map', 'sheet-template', 'document']);
  });

  it('a document the master does not manage does not move', () => {
    const notHis = library({ documents: [{ ...CARTA, canManage: false }] });
    expect(movablePieceOf(notHis, documentKey(CARTA.id))).toBeNull();
  });

  it('a map, a template or a grid locked by the plan does not move', () => {
    const locked = library({
      maps: [{ ...MUNDO, planLocked: true }],
      sheetTemplates: [{ ...TORMENTA, planLocked: true }],
      scenes: [{ ...OSSUARIO, planLocked: true }],
    });
    expect(movablePieceOf(locked, mapKey(MUNDO.id))).toBeNull();
    expect(movablePieceOf(locked, sheetTemplateKey(TORMENTA.id))).toBeNull();
    expect(movablePieceOf(locked, sceneKey(OSSUARIO.id))).toBeNull();
  });

  it('the root, "Sem pasta" and a key nobody has are no piece', () => {
    expect(movablePieceOf(library(), null)).toBeNull();
    expect(movablePieceOf(library(), 'loose')).toBeNull();
    expect(movablePieceOf(library(), imageKey('nobody'))).toBeNull();
  });
});

describe('moveIntentOf', () => {
  const to = CATACUMBAS.id;

  it('a grid, an image, a map and a folder send their update with the new folder', () => {
    expect(moveIntentOf(library(), { kind: 'scene', id: OSSUARIO.id }, null)).toEqual({
      intent: 'updateScene',
      sceneId: OSSUARIO.id,
      changes: { folderId: null },
    });
    expect(moveIntentOf(library(), { kind: 'image', id: RETRATO.id }, to)).toEqual({
      intent: 'updateImage',
      imageId: RETRATO.id,
      changes: { folderId: to },
    });
    expect(moveIntentOf(library(), { kind: 'map', id: MUNDO.id }, to)).toEqual({
      intent: 'updateMap',
      mapId: MUNDO.id,
      changes: { folderId: to },
    });
    expect(moveIntentOf(library(), { kind: 'folder', id: CATACUMBAS.id }, null)).toEqual({
      intent: 'updateFolder',
      folderId: CATACUMBAS.id,
      changes: { parentId: null },
    });
  });

  it('a template and a document carry the version they were at', () => {
    expect(moveIntentOf(library(), { kind: 'sheet-template', id: TORMENTA.id }, to)).toEqual({
      intent: 'updateSheetTemplate',
      templateId: TORMENTA.id,
      changes: { expectedVersion: 2, folderId: to },
    });
    expect(moveIntentOf(library(), { kind: 'document', id: CARTA.id }, to)).toEqual({
      intent: 'updateDocument',
      documentId: CARTA.id,
      changes: { actionId: expect.any(String), expectedVersion: 4, folderId: to },
    });
  });

  it('a sheet goes with an action id of its own', () => {
    expect(moveIntentOf(library(), { kind: 'sheet', id: RESERVA.id }, to)).toEqual({
      intent: 'updateSheet',
      sheetId: RESERVA.id,
      changes: { actionId: expect.any(String), folderId: to },
    });
  });

  it('a piece already in that folder sends nothing', () => {
    const pieces = [
      { kind: 'scene', id: OSSUARIO.id, at: CATACUMBAS.id },
      { kind: 'image', id: RETRATO.id, at: ATO_1.id },
      { kind: 'map', id: MUNDO.id, at: ATO_1.id },
      { kind: 'sheet-template', id: TORMENTA.id, at: ATO_1.id },
      { kind: 'document', id: CARTA.id, at: ATO_1.id },
      { kind: 'sheet', id: RESERVA.id, at: ATO_1.id },
      { kind: 'folder', id: CATACUMBAS.id, at: ATO_1.id },
    ] as const;
    for (const { kind, id, at } of pieces) {
      expect(moveIntentOf(library(), { kind, id }, at)).toBeNull();
    }
  });

  it('a document the master does not manage sends nothing', () => {
    const notHis = library({ documents: [{ ...CARTA, canManage: false }] });
    expect(moveIntentOf(notHis, { kind: 'document', id: CARTA.id }, to)).toBeNull();
  });
});
