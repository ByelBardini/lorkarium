import {
  LORKARIUM_MAP_FORMAT_VERSION,
  lorkariumMapFileDto,
  lorkariumMapFileHeaderDto,
  type LorkariumMapFileDto,
} from '@lorkarium/contracts';
import { base64ToBytes } from './base64';

export const LORKARIUM_MAP_FILE_EXTENSION = '.lkmap';
/** Above the 20 MiB of the image in base64 plus walls and lights. */
export const LORKARIUM_MAP_FILE_MAX_BYTES = 30 * 1024 * 1024;

export type LorkariumMapProblem =
  'not_json' | 'not_lkmap' | 'newer_version' | 'invalid' | 'over_budget';

/** What a `.lkmap` carries, the background already as the image to send. */
export type LorkariumMap = Pick<
  LorkariumMapFileDto,
  'name' | 'grid' | 'vision' | 'walls' | 'lights'
> &
  Readonly<{ background: Blob }>;

export type LorkariumMapReading =
  Readonly<{ ok: true; map: LorkariumMap }> | Readonly<{ ok: false; problem: LorkariumMapProblem }>;

// Written by code: an invisible character in the source would be lost by an editor.
const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** Whether a picked file is refused before reading it.
 *
 *  Example: `if (lorkariumMapFileTooLarge(file.size)) return refuse('over_budget')` */
export function lorkariumMapFileTooLarge(size: number): boolean {
  return size > LORKARIUM_MAP_FILE_MAX_BYTES;
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    const clean = text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text;
    return { ok: true, value: JSON.parse(clean) as unknown };
  } catch {
    return { ok: false };
  }
}

function refused(problem: LorkariumMapProblem): LorkariumMapReading {
  return { ok: false, problem };
}

function mapOf({ name, grid, vision, walls, lights, background }: LorkariumMapFileDto) {
  const image = new Blob([base64ToBytes(background.data)], { type: background.type });
  return { name, grid, vision, walls, lights, background: image };
}

/** Reads a `.lkmap` text in two steps (header, then strict body), so a newer file says so
 *  instead of failing on a field it does not know.
 *
 *  Example: `const reading = readLorkariumMapFile(await file.text()); if (!reading.ok) show(reading.problem)` */
export function readLorkariumMapFile(text: string): LorkariumMapReading {
  if (lorkariumMapFileTooLarge(text.length)) return refused('over_budget');
  const json = parseJson(text);
  if (!json.ok) return refused('not_json');
  const header = lorkariumMapFileHeaderDto.safeParse(json.value);
  if (!header.success) return refused('not_lkmap');
  if (header.data.formatVersion > LORKARIUM_MAP_FORMAT_VERSION) return refused('newer_version');
  const body = lorkariumMapFileDto.safeParse(json.value);
  return body.success ? { ok: true, map: mapOf(body.data) } : refused('invalid');
}
