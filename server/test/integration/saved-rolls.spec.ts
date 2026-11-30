import {
  apiErrorDto,
  savedRollDto,
  savedRollFolderDto,
  savedRollFoldersResponseDto,
  savedRollNameKey,
  savedRollsResponseDto,
  type SavedRollDto,
} from '@lorkarium/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { SavedRollsDao } from '../../src/modules/saved-rolls/saved-rolls.dao';
import type { SignedInUser } from '../support/sign-in';
import type { Table } from '../support/tables';
import { useTokenTable } from '../support/token-table';
import { setAccountPlan } from '../support/account-plans';

const live = useTokenTable();
// The technical ceilings (50 rolls, 50 folders) are of a table without plan limit; the plan's
// own ceilings are in dice-plan-limit.spec.ts.
beforeEach(() => setAccountPlan(live.connection.db, live.ana.id, 'amigo_do_dono'));
const ATTACK = [{ label: null, expression: '1d20+5' }];

function rollsUrl(table: Table = live.vharn): string {
  return `/api/campaigns/${table.id}/saved-rolls`;
}

function post(user: SignedInUser | null, payload: object, table: Table = live.vharn) {
  return live.http(user, { method: 'POST', url: rollsUrl(table), payload });
}

function patch(user: SignedInUser, savedRollId: string, payload: object) {
  return live.http(user, { method: 'PATCH', url: `${rollsUrl()}/${savedRollId}`, payload });
}

function remove(user: SignedInUser, savedRollId: string) {
  return live.http(user, { method: 'DELETE', url: `${rollsUrl()}/${savedRollId}` });
}

async function listOf(user: SignedInUser): Promise<SavedRollDto[]> {
  const response = await live.http(user, { method: 'GET', url: rollsUrl() });
  return savedRollsResponseDto.parse(response.json()).savedRolls;
}

async function saved(user: SignedInUser, name: string): Promise<SavedRollDto> {
  const response = await post(user, { name, parts: ATTACK });
  if (response.statusCode !== 201) throw new Error(`save answered ${response.body}`);
  return savedRollDto.parse(response.json());
}

function errorOf(response: { json: () => unknown }) {
  return apiErrorDto.parse(response.json());
}

async function spectatorDuda(): Promise<SignedInUser> {
  const duda = await live.signUp('Duda');
  await live.joinAsSpectator(duda, live.vharn);
  return duda;
}

describe('the saved rolls over HTTP', () => {
  it('Bia saves "Acerto": 201 with the roll, trimmed', async () => {
    const response = await post(live.bia, {
      name: ' Acerto ',
      parts: [{ label: ' Espada ', expression: ' 1d20+5 ' }],
    });

    expect(response.statusCode).toBe(201);
    expect(savedRollDto.parse(response.json())).toEqual({
      id: expect.any(String),
      name: 'Acerto',
      folderId: null,
      parts: [{ label: 'Espada', expression: '1d20+5' }],
      planLocked: false,
    });
  });

  it('GET brings only the rolls of Bia, oldest first', async () => {
    const acerto = await saved(live.bia, 'Acerto');
    const bencao = await saved(live.bia, 'Bênção');
    await saved(live.caio, 'Do Caio');

    expect((await listOf(live.bia)).map((roll) => roll.id)).toEqual([acerto.id, bencao.id]);
  });

  it('Caio does not see the rolls of Bia', async () => {
    await saved(live.bia, 'Acerto');

    expect(await listOf(live.caio)).toEqual([]);
  });

  it('Bia renames and changes the pieces: 200 with the roll, and GET has it', async () => {
    const acerto = await saved(live.bia, 'Acerto');
    const parts = [{ label: null, expression: '1d20+7' }];

    const response = await patch(live.bia, acerto.id, { name: 'Acerto com espada', parts });

    expect(response.statusCode).toBe(200);
    expect(await listOf(live.bia)).toEqual([
      { id: acerto.id, name: 'Acerto com espada', folderId: null, parts, planLocked: false },
    ]);
  });

  it('Bia deletes "Acerto": 204 and GET is empty', async () => {
    const acerto = await saved(live.bia, 'Acerto');

    expect((await remove(live.bia, acerto.id)).statusCode).toBe(204);
    expect(await listOf(live.bia)).toEqual([]);
  });

  it('Caio PATCH and DELETE on the roll of Bia are 404 SAVED_ROLL_NOT_FOUND and it stays', async () => {
    const acerto = await saved(live.bia, 'Acerto');

    const patched = await patch(live.caio, acerto.id, { name: 'Meu' });
    const deleted = await remove(live.caio, acerto.id);

    expect([patched.statusCode, deleted.statusCode]).toEqual([404, 404]);
    expect(errorOf(patched)).toEqual({
      code: 'SAVED_ROLL_NOT_FOUND',
      message: 'Saved roll not found',
    });
    expect((await listOf(live.bia)).map((roll) => roll.name)).toEqual(['Acerto']);
  });

  it('a malformed savedRollId is 404 SAVED_ROLL_NOT_FOUND', async () => {
    const response = await remove(live.bia, 'not-a-uuid');

    expect(response.statusCode).toBe(404);
    expect(errorOf(response).code).toBe('SAVED_ROLL_NOT_FOUND');
  });

  it('Duda, a spectator, POST and GET are 403 FORBIDDEN', async () => {
    const duda = await spectatorDuda();

    const posted = await post(duda, { name: 'Acerto', parts: ATTACK });
    const listed = await live.http(duda, { method: 'GET', url: rollsUrl() });

    expect([posted.statusCode, listed.statusCode]).toEqual([403, 403]);
    expect(errorOf(posted).code).toBe('FORBIDDEN');
  });

  it('Bia on the table of Quelm, where she is not a member, is 404 CAMPAIGN_NOT_FOUND (critério 14)', async () => {
    const response = await post(live.bia, { name: 'Acerto', parts: ATTACK }, live.quelm);

    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toEqual({
      code: 'CAMPAIGN_NOT_FOUND',
      message: 'Campaign not found',
    });
  });

  it('"ACÉRTO" after "Acerto" is 409 SAVED_ROLL_NAME_TAKEN; Caio may use the name', async () => {
    await saved(live.bia, 'Acerto');

    const again = await post(live.bia, { name: 'ACÉRTO', parts: ATTACK });

    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('SAVED_ROLL_NAME_TAKEN');
    expect((await post(live.caio, { name: 'ACÉRTO', parts: ATTACK })).statusCode).toBe(201);
  });

  it('with 50 kept, the 51st is 422 SAVED_ROLLS_LIMIT', async () => {
    const rolls = new SavedRollsDao(live.connection.db);
    for (let index = 1; index <= 50; index += 1) {
      const name = `Rolagem ${index}`;
      const row = { name, nameKey: savedRollNameKey(name), parts: ATTACK };
      await rolls.insert({ campaignId: live.vharn.id, userId: live.bia.id, ...row });
    }

    const response = await post(live.bia, { name: 'Mais uma', parts: ATTACK });

    expect(response.statusCode).toBe(422);
    expect(errorOf(response)).toMatchObject({
      code: 'SAVED_ROLLS_LIMIT',
      message: 'You already keep 50 saved rolls at this table',
    });
  });

  it('"2d" is 400 INVALID_DICE_EXPRESSION citing piece 2 and the reason', async () => {
    const parts = [...ATTACK, { label: null, expression: '2d' }];

    const response = await post(live.bia, { name: 'Quebrada', parts });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toEqual({
      code: 'INVALID_DICE_EXPRESSION',
      message: expect.stringMatching(
        /^part 2 \("2d"\) cannot be read: Expected the number of sides/,
      ),
    });
  });

  it('an empty PATCH is 400 INVALID_BODY', async () => {
    const acerto = await saved(live.bia, 'Acerto');

    const response = await patch(live.bia, acerto.id, {});

    expect(response.statusCode).toBe(400);
    expect(errorOf(response).code).toBe('INVALID_BODY');
  });

  it('without a session it is 401', async () => {
    const response = await post(null, { name: 'Acerto', parts: ATTACK });

    expect(response.statusCode).toBe(401);
  });

  it('the 31st write in the minute (POST, PATCH and DELETE summed) is 429 with retryAfterSeconds', async () => {
    const acerto = await saved(live.bia, 'Acerto');
    for (let index = 1; index <= 28; index += 1) {
      await patch(live.bia, acerto.id, { name: `Acerto ${index}` });
    }
    expect((await remove(live.bia, acerto.id)).statusCode).toBe(204);

    const response = await post(live.bia, { name: 'Outra', parts: ATTACK });

    expect(response.statusCode).toBe(429);
    expect(errorOf(response)).toMatchObject({
      code: 'RATE_LIMITED',
      retryAfterSeconds: expect.any(Number),
    });
    expect((await post(live.caio, { name: 'Do Caio', parts: ATTACK })).statusCode).toBe(201);
  });
});

describe('the folders of saved rolls over HTTP', () => {
  const foldersUrl = () => `/api/campaigns/${live.vharn.id}/saved-roll-folders`;

  function postFolder(user: SignedInUser, name: string) {
    return live.http(user, { method: 'POST', url: foldersUrl(), payload: { name } });
  }

  async function folderOf(user: SignedInUser, name: string) {
    const response = await postFolder(user, name);
    if (response.statusCode !== 201) throw new Error(`folder answered ${response.body}`);
    return savedRollFolderDto.parse(response.json());
  }

  it('Bia keeps a roll in her folder, and deleting the folder keeps the roll out of any', async () => {
    const magias = await folderOf(live.bia, 'Magias');
    const acerto = await saved(live.bia, 'Acerto');

    const moved = await patch(live.bia, acerto.id, { folderId: magias.id });
    expect(savedRollDto.parse(moved.json()).folderId).toBe(magias.id);

    const url = `${foldersUrl()}/${magias.id}`;
    const gone = await live.http(live.bia, { method: 'DELETE', url });

    expect(gone.statusCode).toBe(204);
    expect(await listOf(live.bia)).toEqual([{ ...acerto, folderId: null }]);
  });

  it('the rolls answer by name whatever the folder: the name stays unique across folders', async () => {
    const magias = await folderOf(live.bia, 'Magias');
    await post(live.bia, { name: 'Acerto', folderId: magias.id, parts: ATTACK });

    const repeated = await post(live.bia, { name: 'ACÉRTO', parts: ATTACK });

    expect(repeated.statusCode).toBe(409);
    expect(errorOf(repeated).code).toBe('SAVED_ROLL_NAME_TAKEN');
  });

  it('a folder of Bia does not exist for Caio: not listed, not usable, not deletable', async () => {
    const magias = await folderOf(live.bia, 'Magias');
    const lista = await live.http(live.caio, { method: 'GET', url: foldersUrl() });
    const roll = await post(live.caio, { name: 'Luz', folderId: magias.id, parts: ATTACK });
    const url = `${foldersUrl()}/${magias.id}`;
    const gone = await live.http(live.caio, { method: 'DELETE', url });

    expect(savedRollFoldersResponseDto.parse(lista.json()).folders).toEqual([]);
    expect(roll.statusCode).toBe(404);
    expect(errorOf(roll).code).toBe('SAVED_ROLL_FOLDER_NOT_FOUND');
    expect(gone.statusCode).toBe(404);
  });

  async function subfolderOf(user: SignedInUser, name: string, parentId: string) {
    const payload = { name, parentId };
    const response = await live.http(user, { method: 'POST', url: foldersUrl(), payload });
    if (response.statusCode !== 201) throw new Error(`subfolder answered ${response.body}`);
    return savedRollFolderDto.parse(response.json());
  }

  function patchFolder(user: SignedInUser, folderId: string, payload: object) {
    const url = `${foldersUrl()}/${folderId}`;
    return live.http(user, { method: 'PATCH', url, payload });
  }

  it('Bia nests Raça > Elfo, moves Elfo to the root and back, and the list says each parent', async () => {
    const raca = await folderOf(live.bia, 'Raça');
    const elfo = await subfolderOf(live.bia, 'Elfo', raca.id);

    const atRoot = await patchFolder(live.bia, elfo.id, { parentId: null });
    const back = await patchFolder(live.bia, elfo.id, { parentId: raca.id });
    const list = await live.http(live.bia, { method: 'GET', url: foldersUrl() });

    expect(savedRollFolderDto.parse(atRoot.json()).parentId).toBeNull();
    expect(back.statusCode).toBe(200);
    expect(savedRollFoldersResponseDto.parse(list.json()).folders).toEqual([
      { id: raca.id, name: 'Raça', parentId: null },
      { id: elfo.id, name: 'Elfo', parentId: raca.id },
    ]);
  });

  it('a folder inside its own subfolder is 409 and the sixth level is 422', async () => {
    const levels = [await folderOf(live.bia, 'Nível 1')];
    for (const level of [2, 3, 4, 5]) {
      const parent = levels.at(-1)?.id ?? '';
      levels.push(await subfolderOf(live.bia, `Nível ${level}`, parent));
    }
    const [first, , , , fifth] = levels;

    const cycle = await patchFolder(live.bia, first?.id ?? '', { parentId: fifth?.id });
    const payload = { name: 'Nível 6', parentId: fifth?.id };
    const deep = await live.http(live.bia, { method: 'POST', url: foldersUrl(), payload });

    expect(cycle.statusCode).toBe(409);
    expect(errorOf(cycle)).toEqual({
      code: 'SAVED_ROLL_FOLDER_CYCLE',
      message: 'A folder cannot go inside itself',
    });
    expect(deep.statusCode).toBe(422);
    expect(errorOf(deep).code).toBe('SAVED_ROLL_FOLDER_TOO_DEEP');
  });

  it('deleting Elfo lifts its subfolder and its roll to Raça', async () => {
    const raca = await folderOf(live.bia, 'Raça');
    const elfo = await subfolderOf(live.bia, 'Elfo', raca.id);
    const alto = await subfolderOf(live.bia, 'Alto-elfo', elfo.id);
    const acerto = await saved(live.bia, 'Acerto');
    await patch(live.bia, acerto.id, { folderId: elfo.id });

    const url = `${foldersUrl()}/${elfo.id}`;
    const gone = await live.http(live.bia, { method: 'DELETE', url });
    const list = await live.http(live.bia, { method: 'GET', url: foldersUrl() });

    expect(gone.statusCode).toBe(204);
    expect(savedRollFoldersResponseDto.parse(list.json()).folders).toEqual([
      { id: raca.id, name: 'Raça', parentId: null },
      { id: alto.id, name: 'Alto-elfo', parentId: raca.id },
    ]);
    expect(await listOf(live.bia)).toEqual([{ ...acerto, folderId: raca.id }]);
  });

  it("Caio cannot nest under Bia's folder nor move Bia's folder", async () => {
    const raca = await folderOf(live.bia, 'Raça');
    const payload = { name: 'Minha', parentId: raca.id };
    const nested = await live.http(live.caio, { method: 'POST', url: foldersUrl(), payload });
    const moved = await patchFolder(live.caio, raca.id, { parentId: null });

    expect(nested.statusCode).toBe(404);
    expect(errorOf(nested).code).toBe('SAVED_ROLL_FOLDER_NOT_FOUND');
    expect(moved.statusCode).toBe(404);
  });

  it('a repeated folder name is 409, and a spectator is 403', async () => {
    await folderOf(live.bia, 'Magias');
    const repeated = await postFolder(live.bia, 'MÁGIAS');
    const duda = await spectatorDuda();
    const refused = await postFolder(duda, 'Minha');

    expect(errorOf(repeated).code).toBe('SAVED_ROLL_FOLDER_NAME_TAKEN');
    expect(repeated.statusCode).toBe(409);
    expect(refused.statusCode).toBe(403);
  });
});
