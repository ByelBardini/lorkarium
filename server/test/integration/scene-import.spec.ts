import { libraryDto, librarySceneDto, type UserPlan } from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { setAccountPlan } from '../support/account-plans';
import { gridAck } from '../support/grids';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';

const live = useTokenTable();
beforeEach(() => anaOn('lenda'));

function anaOn(plan: UserPlan): Promise<void> {
  return setAccountPlan(live.connection.db, live.ana.id, plan);
}

function scenesUrl(table: Table = live.vharn): string {
  return `/api/campaigns/${table.id}/scenes`;
}

function body(backgroundAssetId: string, changes: Record<string, unknown> = {}) {
  return {
    name: 'Cripta do Rei Afogado',
    folderId: null,
    backgroundAssetId,
    grid: { widthCells: 12, heightCells: 8, visible: true, opacity: 25 },
    vision: 'dark',
    walls: [
      {
        kind: 'door',
        shape: 'line',
        x: 5.5,
        y: 7,
        width: 1,
        height: 0,
        points: [
          [0, 0],
          [1, 0],
        ],
        doorState: 'open',
      },
    ],
    lights: [{ x: 6, y: 4, bright: 2, dim: 2, color: '#ffd9a0' }],
    ...changes,
  };
}

function importInto(payload: object, user = live.ana) {
  return live.http(user, { method: 'POST', url: `${scenesUrl()}/imports`, payload });
}

async function vharnImage(): Promise<string> {
  return (await live.sendImage(live.ana, live.vharn)).id;
}

async function gridCount(): Promise<number> {
  const response = await live.http(live.ana, { method: 'GET', url: scenesUrl() });
  return libraryDto.parse(response.json()).scenes.length;
}

describe('POST /campaigns/:campaignId/scenes/imports', () => {
  it('creates the private grid with background, vision, walls and lights, seen on board:sync', async () => {
    const assetId = await vharnImage();

    const response = await importInto(body(assetId));

    expect(response.statusCode, response.body).toBe(201);
    const card = librarySceneDto.parse(response.json());
    expect(card).toMatchObject({ visibility: 'private', widthCells: 12, heightCells: 8 });
    expect(card.background?.assetId).toBe(assetId);
    const client = await live.atTable(live.ana, live.vharn);
    const ack = await gridAck(client, 'board:sync', live.vharn, card.id);
    if (!ack.ok) throw new Error(`sync refused with ${ack.error.code}`);
    expect(ack.state.scene.vision).toBe('dark');
    expect(ack.state.walls).toMatchObject([{ kind: 'door', doorState: 'open', x: 5.5 }]);
    expect(ack.state.lights).toMatchObject([{ x: 6, y: 4, color: '#ffd9a0', lit: true }]);
  });

  it('creates the tokens on the objects layer, the later one on top', async () => {
    const assetId = await vharnImage();
    const imageAssetId = (await live.sendImage(live.ana, live.vharn, 'token')).id;
    const token = { name: 'Mesa', col: 1, row: 2, width: 2, height: 1, imageAssetId };
    const tokens = [token, { ...token, name: 'Vela' }];

    const response = await importInto(body(assetId, { tokens }));

    expect(response.statusCode, response.body).toBe(201);
    const card = librarySceneDto.parse(response.json());
    const client = await live.atTable(live.ana, live.vharn);
    const ack = await gridAck(client, 'board:sync', live.vharn, card.id);
    if (!ack.ok) throw new Error(`sync refused with ${ack.error.code}`);
    const bottomFirst = [...ack.state.tokens].sort((a, b) => a.stackOrder - b.stackOrder);
    expect(bottomFirst.map(({ name }) => name)).toEqual(['Mesa', 'Vela']);
    expect(bottomFirst[0]).toMatchObject({ layer: 'objects', frame: 'square', imageAssetId });
  });

  it('a player is 403 FORBIDDEN and nothing is saved', async () => {
    const assetId = await vharnImage();

    const response = await importInto(body(assetId), live.bia);

    expect(response.statusCode, response.body).toBe(403);
    expect(await gridCount()).toBe(1);
  });

  it('a narrador table is 403 PLAN_LIMIT mapImport and nothing is saved', async () => {
    const assetId = await vharnImage();
    await anaOn('narrador');

    const response = await importInto(body(assetId));

    expect(response.statusCode, response.body).toBe(403);
    expect(response.json()).toMatchObject({
      code: 'PLAN_LIMIT',
      planLimit: { resource: 'mapImport', limit: 0, plan: 'narrador' },
    });
    expect(await gridCount()).toBe(1);
  });

  it('a background of Quelm is 404 in Vharn and nothing is saved', async () => {
    const quelmImage = await live.sendImage(live.caio, live.quelm);

    const response = await importInto(body(quelmImage.id));

    expect(response.statusCode, response.body).toBe(404);
    expect(response.json()).toMatchObject({ code: 'ASSET_NOT_FOUND' });
    expect(await gridCount()).toBe(1);
  });

  it('a light outside the grid is 422 OUT_OF_SCENE and nothing is saved', async () => {
    const assetId = await vharnImage();
    const lights = [{ x: 13, y: 4, bright: 2, dim: 2, color: '#ffd9a0' }];

    const response = await importInto(body(assetId, { lights }));

    expect(response.statusCode, response.body).toBe(422);
    expect(response.json()).toMatchObject({ code: 'OUT_OF_SCENE' });
    expect(await gridCount()).toBe(1);
  });

  it('a body that breaks the contract is 400', async () => {
    const response = await importInto(body('not-an-id'));

    expect(response.statusCode, response.body).toBe(400);
  });
});
