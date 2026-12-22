import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { BOARD_EVENTS } from '../../src/board/board.dto';
import {
  createPortalCommandDto,
  crossPortalCommandDto,
  deletePortalCommandDto,
  portalContentDto,
  portalCreatedDto,
  portalDeletedDto,
  portalDto,
  portalUpdatedDto,
  setPortalHiddenCommandDto,
  tokensTeleportedDto,
  updatePortalCommandDto,
} from '../../src/board/portal.dto';

const PORTAL_ID = '5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a';
const KAEL_ID = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
const IMAGE_ID = 'c3d4e5f6-a7b8-4c9d-8e1f-2a3b4c5d6e7f';
const BASE = {
  actionId: '0f8b5b8e-1c1f-4d7c-9a51-6b3c2d1e0f9a',
  campaignId: '3b9c1a7e-5d2f-4e8a-b6c4-1f0e9d8c7b6a',
};
const EVENT = {
  campaignId: BASE.campaignId,
  sceneId: '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d',
  version: 2,
  at: '2026-12-22T12:00:00.000Z',
};
/** The tower stairs: 2×1 lying down at one end, 1×3 standing with an image at the other. */
const STAIRS = {
  name: 'Escada da torre',
  color: 'violet',
  a: { col: 0, row: 4, width: 2, height: 1, imageAssetId: null },
  b: { col: 12, row: 7, width: 1, height: 3, imageAssetId: IMAGE_ID },
};

function refusedPaths(dto: z.ZodType, input: unknown): string[] {
  const issues = dto.safeParse(input).error?.issues ?? [];
  return [...new Set(issues.map((issue) => issue.path.join('.')))];
}

function distinctIds(count: number): string[] {
  return Array.from(
    { length: count },
    (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  );
}

describe('portalContentDto, the two ends', () => {
  it('an end of 2×1 and another of 1×3 with an image are accepted as sent', () => {
    expect(portalContentDto.parse(STAIRS)).toEqual(STAIRS);
  });

  it('an end of 10×10, the largest, is accepted as sent', () => {
    const wide = { ...STAIRS, a: { ...STAIRS.a, width: 10, height: 10 } };
    expect(portalContentDto.parse(wide)).toEqual(wide);
  });

  it.each([
    ['a', 'width', 0],
    ['a', 'height', 11],
    ['b', 'width', 1.5],
    ['b', 'col', -1],
    ['a', 'row', 2.5],
    ['b', 'imageAssetId', 'escada.png'],
  ] as const)('end %s with %s of %s is refused on that field', (end, field, value) => {
    const portal = { ...STAIRS, [end]: { ...STAIRS[end], [field]: value } };
    expect(refusedPaths(portalContentDto, portal)).toEqual([`${end}.${field}`]);
  });

  it('a portal without its b end is refused on b', () => {
    expect(refusedPaths(portalContentDto, { ...STAIRS, b: undefined })).toEqual(['b']);
  });
});

describe('portalContentDto, the name', () => {
  it('spaces around the name are trimmed', () => {
    expect(portalContentDto.parse({ ...STAIRS, name: '  Alçapão ' }).name).toBe('Alçapão');
  });

  it('a pair without a name (null) is accepted', () => {
    expect(portalContentDto.parse({ ...STAIRS, name: null }).name).toBeNull();
  });

  it('a name of 40 characters is accepted', () => {
    const name = 'a'.repeat(40);
    expect(portalContentDto.parse({ ...STAIRS, name }).name).toBe(name);
  });

  it.each([
    ['only spaces', '   '],
    ['41 characters', 'a'.repeat(41)],
  ])('a name of %s is refused on name', (_situation, name) => {
    expect(refusedPaths(portalContentDto, { ...STAIRS, name })).toEqual(['name']);
  });
});

describe('portalContentDto, the color', () => {
  it.each([
    ['moss', 'moss'],
    ['#FFAA00', '#ffaa00'],
  ])('a color of %s is saved as %s', (sent, saved) => {
    expect(portalContentDto.parse({ ...STAIRS, color: sent }).color).toBe(saved);
  });

  it('a color of azul is refused on color: a palette name or #rrggbb', () => {
    expect(refusedPaths(portalContentDto, { ...STAIRS, color: 'azul' })).toEqual(['color']);
  });
});

describe('portal commands', () => {
  const COMMANDS = [
    ['portal:create', createPortalCommandDto, { ...BASE, portal: STAIRS, hidden: true }],
    ['portal:update', updatePortalCommandDto, { ...BASE, portalId: PORTAL_ID, portal: STAIRS }],
    ['portal:setHidden', setPortalHiddenCommandDto, { ...BASE, portalId: PORTAL_ID, hidden: true }],
    ['portal:delete', deletePortalCommandDto, { ...BASE, portalId: PORTAL_ID }],
    ['portal:cross', crossPortalCommandDto, { ...BASE, portalId: PORTAL_ID, tokenIds: [KAEL_ID] }],
  ] as const;

  it.each(COMMANDS)('%s is accepted as sent', (_event, dto, command) => {
    expect(dto.parse(command)).toEqual(command);
  });

  it.each(COMMANDS)('%s carrying a forged userId is refused', (_event, dto, command) => {
    const result = dto.safeParse({ ...command, userId: KAEL_ID });
    expect(result.error?.issues).toMatchObject([{ code: 'unrecognized_keys', keys: ['userId'] }]);
  });

  it('creating without saying whether it is hidden is refused on hidden', () => {
    expect(refusedPaths(createPortalCommandDto, { ...BASE, portal: STAIRS })).toEqual(['hidden']);
  });

  it.each([
    ['portal:update', updatePortalCommandDto, { portal: STAIRS }],
    ['portal:delete', deletePortalCommandDto, {}],
  ] as const)('%s keeps the whole content expected by the undo', (_event, dto, fields) => {
    const command = { ...BASE, portalId: PORTAL_ID, ...fields, expect: { ...STAIRS, name: null } };
    expect(dto.parse(command)).toEqual(command);
  });

  it('an expect without the b end is refused: the precondition is the whole content', () => {
    const command = { ...BASE, portalId: PORTAL_ID, expect: { ...STAIRS, b: undefined } };
    expect(refusedPaths(deletePortalCommandDto, command)).toEqual(['expect.b']);
  });
});

describe('crossPortalCommandDto, the group', () => {
  const crossing = (tokenIds: string[]) => ({ ...BASE, portalId: PORTAL_ID, tokenIds });

  it('64 tokens crossing together are accepted', () => {
    expect(crossPortalCommandDto.parse(crossing(distinctIds(64))).tokenIds).toHaveLength(64);
  });

  it.each([
    ['no token', []],
    ['65 tokens', distinctIds(65)],
    ['the same token twice', [KAEL_ID, KAEL_ID]],
  ])('a crossing of %s is refused on tokenIds', (_situation, tokenIds) => {
    expect(refusedPaths(crossPortalCommandDto, crossing(tokenIds))).toEqual(['tokenIds']);
  });
});

describe('portal events', () => {
  const PORTAL = { id: PORTAL_ID, ...STAIRS, hidden: false };

  it.each([
    ['portal:created', portalCreatedDto],
    ['portal:updated', portalUpdatedDto],
  ])('%s carries the whole pair', (_event, dto) => {
    const event = { ...EVENT, portal: PORTAL };
    expect(dto.parse(event)).toEqual(event);
  });

  it('a confirmed portal without hidden is refused on hidden', () => {
    expect(refusedPaths(portalDto, { ...PORTAL, hidden: undefined })).toEqual(['hidden']);
  });

  it('portal:deleted carries only the id of the pair', () => {
    const event = { ...EVENT, portalId: PORTAL_ID };
    expect(portalDeletedDto.parse(event)).toEqual(event);
  });

  it('token:teleportedMany carries the arrival cells and the patrols it paused', () => {
    const event = {
      ...EVENT,
      moves: [{ tokenId: KAEL_ID, col: 12, row: 8 }],
      patrolPauses: [{ tokenId: KAEL_ID, col: 12, row: 8, facing: 90, step: 3 }],
    };
    expect(tokensTeleportedDto.parse(event)).toEqual(event);
  });

  it('token:teleportedMany naming the portal is refused: it would give a hidden pair away', () => {
    const event = { ...EVENT, moves: [], portalId: PORTAL_ID };
    expect(tokensTeleportedDto.safeParse(event).error?.issues).toMatchObject([
      { code: 'unrecognized_keys', keys: ['portalId'] },
    ]);
  });
});

describe('BOARD_EVENTS, the portals', () => {
  it('commands and confirmations go by the names of the wire', () => {
    expect(BOARD_EVENTS).toMatchObject({
      createPortal: 'portal:create',
      updatePortal: 'portal:update',
      setPortalHidden: 'portal:setHidden',
      deletePortal: 'portal:delete',
      crossPortal: 'portal:cross',
      portalCreated: 'portal:created',
      portalUpdated: 'portal:updated',
      portalDeleted: 'portal:deleted',
      tokensTeleported: 'token:teleportedMany',
    });
  });
});
