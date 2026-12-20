import { describe, expect, it } from 'vitest';
import {
  LORKARIUM_MAP_FILE_MAX_BYTES,
  lorkariumMapFileTooLarge,
  readLorkariumMapFile,
} from '@/lib/lorkarium-map-file';
import { lkmapFile, lkmapText } from '../support/lorkarium-map-fixtures';

describe('readLorkariumMapFile', () => {
  it('reads the reference file of the contract, the background as a WebP Blob', async () => {
    const reading = readLorkariumMapFile(lkmapText());

    if (!reading.ok) throw new Error(`refused: ${reading.problem}`);
    expect(reading.map).toMatchObject({ name: 'Cripta do Rei Afogado', vision: 'dark' });
    expect(reading.map.walls).toHaveLength(3);
    expect(reading.map.background.type).toBe('image/webp');
    const head = new TextDecoder().decode((await reading.map.background.arrayBuffer()).slice(0, 4));
    expect(head).toBe('RIFF');
  });

  it('reads a file that starts with a byte order mark', () => {
    expect(readLorkariumMapFile(`${String.fromCharCode(0xfeff)}${lkmapText()}`).ok).toBe(true);
  });

  it.each([
    ['text that is not JSON', 'oi', 'not_json'],
    ['a sheet template', JSON.stringify({ format: 'lorkarium-sheet-template' }), 'not_lkmap'],
    ['a file without format', '{}', 'not_lkmap'],
    ['formatVersion 2', lkmapText({ formatVersion: 2, novidade: true }), 'newer_version'],
    ['a body out of contract', lkmapText({ walls: 'nenhuma' }), 'invalid'],
    ['a text past the cap', ' '.repeat(LORKARIUM_MAP_FILE_MAX_BYTES + 1), 'over_budget'],
  ])('refuses %s', (_case, text, problem) => {
    expect(readLorkariumMapFile(text)).toEqual({ ok: false, problem });
  });

  it('keeps the fields of the file apart from the envelope', () => {
    const reading = readLorkariumMapFile(lkmapText());

    expect(reading.ok && Object.keys(reading.map).sort()).toEqual(
      ['background', 'grid', 'lights', 'name', 'tokenImages', 'tokens', 'vision', 'walls'].sort(),
    );
  });

  it('reads the tokens and their images as WebP Blobs', () => {
    const tokens = [{ name: 'Mesa', col: 1, row: 2, width: 2, height: 1, image: 0 }];
    const tokenImages = [{ type: 'image/webp', data: 'UklGRg==' }];

    const reading = readLorkariumMapFile(lkmapText({ tokens, tokenImages }));

    if (!reading.ok) throw new Error(`refused: ${reading.problem}`);
    expect(reading.map.tokens).toEqual(tokens);
    expect(reading.map.tokenImages.map(({ type }) => type)).toEqual(['image/webp']);
  });

  it('refuses before reading a picked file above 64 MiB', () => {
    expect(lorkariumMapFileTooLarge(64 * 1024 * 1024)).toBe(false);
    expect(lorkariumMapFileTooLarge(64 * 1024 * 1024 + 1)).toBe(true);
    expect(lkmapFile().name).toBe('cripta.lkmap');
  });
});
