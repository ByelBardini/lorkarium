import { SCENE_NAME_MAX_LENGTH, type ImportSceneRequestDto } from '@lorkarium/contracts';
import { useState } from 'react';
import { imageFailureMessage } from '@/components/image-picker-messages';
import {
  lorkariumMapFileTooLarge,
  readLorkariumMapFile,
  type LorkariumMap,
  type LorkariumMapReading,
} from '@/lib/lorkarium-map-file';
import type { AssetsResult } from '@/services/assets-api';
import { lorkariumMapProblemMessage } from './library-messages';

export type PendingSceneImport = Readonly<{ folderId: string | null; map: LorkariumMap }>;

export type SceneImportPorts = Readonly<{
  uploadBackground: (image: Blob) => Promise<AssetsResult>;
  /** Creates the grid; resolves when the library was read again. */
  importScene: (input: ImportSceneRequestDto) => Promise<void>;
  /** The library's last refusal, read after the create resolves. */
  refusal: string | null;
}>;

export type SceneImporter = Readonly<{
  /** The `ref` of the hidden file input. */
  attachInput: (input: HTMLInputElement | null) => void;
  /** "Importar mapa do Daidalos…" (`null` = the root): opens the file picker for that folder. */
  choose: (folderId: string | null) => void;
  readFile: (file: File | undefined) => Promise<void>;
  /** Why the picked file was refused, before any confirmation. */
  problem: string | null;
  /** The file read and waiting for "Importar". */
  pending: PendingSceneImport | null;
  sending: boolean;
  /** The refusal of the image or of the create; the dialog stays open. */
  sendError: string | null;
  confirm: (name: string) => Promise<void>;
  cancel: () => void;
}>;

type Phase = 'idle' | 'sending' | 'sent';

/** The name a map proposes for its grid: cut at the ceiling of a grid name.
 *
 *  Example: `sceneNameOf('a'.repeat(80)).length // 60` */
export function sceneNameOf(mapName: string): string {
  return mapName.slice(0, SCENE_NAME_MAX_LENGTH).trim();
}

async function readPicked(file: File): Promise<LorkariumMapReading> {
  if (lorkariumMapFileTooLarge(file.size)) return { ok: false, problem: 'over_budget' };
  return readLorkariumMapFile(await file.text());
}

function requestOf(
  { folderId, map }: PendingSceneImport,
  name: string,
  backgroundAssetId: string,
): ImportSceneRequestDto {
  const { grid, vision, walls, lights } = map;
  return { name, folderId, backgroundAssetId, grid, vision, walls, lights };
}

/** The import of a `.lkmap`: pick a file for a folder, read it in the client and, once the
 *  master confirms, send the image and then create the grid; a refused file creates nothing.
 *
 *  Example: `const importer = useSceneImport({ uploadBackground, importScene, refusal })` */
export function useSceneImport(ports: SceneImportPorts): SceneImporter {
  const [input, attachInput] = useState<HTMLInputElement | null>(null);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingSceneImport | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [imageError, setImageError] = useState<string | null>(null);
  const sent = phase === 'sent';
  const imported = sent && !ports.refusal && !imageError;
  const readFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    const reading = await readPicked(file);
    setProblem(reading.ok ? null : lorkariumMapProblemMessage(reading.problem));
    setPhase('idle');
    setImageError(null);
    setPending(reading.ok ? { folderId, map: reading.map } : null);
  };
  const confirm = async (name: string): Promise<void> => {
    if (!pending) return;
    setPhase('sending');
    setImageError(null);
    const uploaded = await ports.uploadBackground(pending.map.background);
    if (!uploaded.ok) {
      setImageError(imageFailureMessage(uploaded.failure));
      return setPhase('idle');
    }
    await ports.importScene(requestOf(pending, name, uploaded.asset.id));
    setPhase('sent');
  };
  const choose = (folder: string | null): void => {
    setFolderId(folder);
    setProblem(null);
    input?.click();
  };
  return {
    attachInput,
    choose,
    readFile,
    problem,
    pending: imported ? null : pending,
    sending: phase === 'sending',
    sendError: imageError ?? (sent ? ports.refusal : null),
    confirm,
    cancel: () => setPending(null),
  };
}
