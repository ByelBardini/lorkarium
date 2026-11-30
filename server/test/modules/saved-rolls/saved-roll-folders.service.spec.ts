import { describe, expect, it } from 'vitest';
import { SavedRollFoldersService } from '../../../src/modules/saved-rolls/saved-roll-folders.service';
import {
  BIA_ID,
  CAIO_ID,
  DUDA_ID,
  VHARN_ID,
  campaignMemberPo,
} from '../../support/campaigns-factories';
import { MembershipReadsFake } from '../../support/campaigns-fakes';
import {
  MAGIAS_ID,
  SavedRollFoldersDaoFake,
  SavedRollsDaoFake,
  SavedRollsTransactionRunnerFake,
  savedRollFolderPo,
  savedRollPo,
} from '../../support/saved-rolls-fakes';
import { planAccount } from '../../support/plan-account-fakes';

const BIA = { campaignId: VHARN_ID, userId: BIA_ID };
const CAIO = { campaignId: VHARN_ID, userId: CAIO_ID };
const DUDA = { campaignId: VHARN_ID, userId: DUDA_ID };
const CURA_ID = '5c7e9a1b-3d5f-4a6c-8e0b-2d4f6a8c0e1b';
const ATAQUES_ID = '8e0a2c4d-6f8b-4c1d-9e3f-5a7c9e1b3d5f';

function setup(maxFolders = 50, maxDepth = 5) {
  const journal: string[] = [];
  const members = new MembershipReadsFake([
    campaignMemberPo({ userId: BIA_ID, role: 'player' }),
    campaignMemberPo({ userId: CAIO_ID, role: 'player' }),
    campaignMemberPo({ userId: DUDA_ID, role: 'spectator' }),
  ]);
  const rolls = new SavedRollsDaoFake(journal);
  const folders = new SavedRollFoldersDaoFake(journal, [savedRollFolderPo()]);
  const transaction = new SavedRollsTransactionRunnerFake(journal, { rolls, folders }).run;
  const service = new SavedRollFoldersService({
    members,
    folders,
    transaction,
    maxFolders,
    maxDepth,
  });
  return { service, journal, folders, rolls };
}

describe('SavedRollFoldersService', () => {
  it('Bia lists hers and Caio sees none of them', async () => {
    const { service } = setup();

    expect(await service.list(BIA)).toEqual([{ id: MAGIAS_ID, name: 'Magias', parentId: null }]);
    expect(await service.list(CAIO)).toEqual([]);
  });

  it('creates under the owner lock: lock → count → insert → commit', async () => {
    const { service, journal } = setup();

    const folder = await service.create(BIA, { name: 'Ataques' });

    expect(journal).toEqual(['lock', 'folder:count', 'folder:insert:Ataques', 'commit']);
    expect(folder.name).toBe('Ataques');
  });

  it('a repeated name, ignoring accents, is SAVED_ROLL_FOLDER_NAME_TAKEN', async () => {
    const { service } = setup();

    await expect(service.create(BIA, { name: 'MÁGIAS' })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_NAME_TAKEN',
    });
  });

  it('the folder past the ceiling is SAVED_ROLL_FOLDERS_LIMIT and nothing is inserted', async () => {
    const { service, journal } = setup(1);

    await expect(service.create(BIA, { name: 'Ataques' })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDERS_LIMIT',
    });
    expect(journal).not.toContain('folder:insert:Ataques');
  });

  it('at a free table the first folder is PLAN_LIMIT savedRollFolders and nothing is inserted', async () => {
    const { service, journal, rolls } = setup();
    rolls.tablePlans.set(VHARN_ID, planAccount({ plan: 'free' }));

    await expect(service.create(BIA, { name: 'Ataques' })).rejects.toMatchObject({
      code: 'PLAN_LIMIT',
      resource: 'savedRollFolders',
      limit: 0,
      plan: 'free',
    });
    expect(journal).toEqual(['lock', 'folder:count']);
  });

  it('at a free table Bia on Apoiador creates up to 5 folders, the 6th refused naming her plan', async () => {
    const { service, rolls, folders } = setup();
    rolls.tablePlans.set(VHARN_ID, planAccount({ plan: 'free' }));
    rolls.memberPlans.set(BIA_ID, planAccount({ plan: 'apoiador' }));

    for (const name of ['Ataques', 'Defesa', 'Perícias', 'Cura'])
      await service.create(BIA, { name: name });

    expect(folders.rows.filter((row) => row.userId === BIA_ID)).toHaveLength(5);
    await expect(service.create(BIA, { name: 'Extra' })).rejects.toMatchObject({
      code: 'PLAN_LIMIT',
      resource: 'savedRollFolders',
      limit: 5,
      plan: 'apoiador',
      holder: 'account',
    });
  });

  it('at a narrador table Bia creates a folder', async () => {
    const { service, journal, rolls } = setup();
    rolls.tablePlans.set(VHARN_ID, planAccount({ plan: 'narrador' }));

    await service.create(BIA, { name: 'Ataques' });

    expect(journal).toContain('folder:insert:Ataques');
  });

  it('at a free table Bia still renames the folder she kept from before', async () => {
    const { service, rolls } = setup();
    rolls.tablePlans.set(VHARN_ID, planAccount({ plan: 'free' }));

    expect(await service.update(BIA, MAGIAS_ID, { name: 'Feitiços' })).toMatchObject({
      name: 'Feitiços',
    });
  });

  it('renames her folder', async () => {
    const { service } = setup();

    expect(await service.update(BIA, MAGIAS_ID, { name: 'Feitiços' })).toEqual({
      id: MAGIAS_ID,
      name: 'Feitiços',
      parentId: null,
    });
  });

  it('renaming or deleting a folder of someone else finds nothing', async () => {
    const { service, folders, rolls } = setup();
    rolls.owners.add(`${VHARN_ID}:${CAIO_ID}`);

    await expect(service.update(CAIO, MAGIAS_ID, { name: 'Minha' })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_NOT_FOUND',
    });
    await expect(service.remove(CAIO, MAGIAS_ID)).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_NOT_FOUND',
    });
    expect(folders.rows.map(({ name }) => name)).toEqual(['Magias']);
  });

  it('deletes her folder', async () => {
    const { service, folders } = setup();

    await service.remove(BIA, MAGIAS_ID);

    expect(folders.rows).toEqual([]);
  });

  it('creates a subfolder under her folder, reading the tree in the lock', async () => {
    const { service, journal } = setup();

    const folder = await service.create(BIA, { name: 'Cura', parentId: MAGIAS_ID });

    expect(folder.parentId).toBe(MAGIAS_ID);
    expect(journal).toEqual([
      'lock',
      'folder:count',
      'folder:list',
      'folder:insert:Cura',
      'commit',
    ]);
  });

  it('a subfolder under the last level is SAVED_ROLL_FOLDER_TOO_DEEP and nothing is inserted', async () => {
    const { service, journal } = setup(50, 1);

    await expect(service.create(BIA, { name: 'Cura', parentId: MAGIAS_ID })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_TOO_DEEP',
      limit: 1,
    });
    expect(journal).not.toContain('folder:insert:Cura');
  });

  it("a subfolder under Caio's folder finds nothing", async () => {
    const { service, folders } = setup();
    folders.rows.push(savedRollFolderPo({ id: CURA_ID, userId: CAIO_ID, nameKey: 'cura' }));

    await expect(service.create(BIA, { name: 'X', parentId: CURA_ID })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_NOT_FOUND',
      folderId: CURA_ID,
    });
  });

  it('moves a folder with its subtree under another, and back to the root', async () => {
    const { service, folders } = setup();
    folders.rows.push(savedRollFolderPo({ id: CURA_ID, name: 'Cura', nameKey: 'cura' }));

    const moved = await service.update(BIA, CURA_ID, { parentId: MAGIAS_ID });
    expect(moved.parentId).toBe(MAGIAS_ID);

    expect((await service.update(BIA, CURA_ID, { parentId: null })).parentId).toBeNull();
  });

  it('moving a folder inside its own subfolder is SAVED_ROLL_FOLDER_CYCLE and nothing changes', async () => {
    const { service, folders, journal } = setup();
    const cura = { id: CURA_ID, name: 'Cura', nameKey: 'cura', parentId: MAGIAS_ID };
    folders.rows.push(savedRollFolderPo(cura));

    await expect(service.update(BIA, MAGIAS_ID, { parentId: CURA_ID })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_CYCLE',
    });
    expect(journal.some((line) => line.startsWith('folder:update'))).toBe(false);
  });

  it('a move that pushes the subtree past the levels is SAVED_ROLL_FOLDER_TOO_DEEP', async () => {
    const { service, folders } = setup(50, 2);
    const cura = { id: CURA_ID, name: 'Cura', nameKey: 'cura', parentId: MAGIAS_ID };
    folders.rows.push(savedRollFolderPo(cura));
    folders.rows.push(savedRollFolderPo({ id: ATAQUES_ID, name: 'Ataques', nameKey: 'ataques' }));

    await expect(service.update(BIA, MAGIAS_ID, { parentId: ATAQUES_ID })).rejects.toMatchObject({
      code: 'SAVED_ROLL_FOLDER_TOO_DEEP',
    });
  });

  it('deleting a subfolder lifts its subfolders and rolls to its parent before deleting', async () => {
    const { service, folders, rolls, journal } = setup();
    folders.rows.push(
      savedRollFolderPo({ id: CURA_ID, name: 'Cura', nameKey: 'cura', parentId: MAGIAS_ID }),
      savedRollFolderPo({ id: ATAQUES_ID, name: 'Ataques', nameKey: 'ataques', parentId: CURA_ID }),
    );
    rolls.rows.push(savedRollPo({ folderId: CURA_ID }));

    await service.remove(BIA, CURA_ID);

    expect(journal).toEqual([
      'lock',
      'folder:find',
      `folder:lift:${CURA_ID}→${MAGIAS_ID}`,
      `move-out:${CURA_ID}→${MAGIAS_ID}`,
      `folder:remove:${CURA_ID}`,
      'commit',
    ]);
    expect(folders.rows.find(({ id }) => id === ATAQUES_ID)?.parentId).toBe(MAGIAS_ID);
    expect(rolls.rows[0]?.folderId).toBe(MAGIAS_ID);
  });

  it('deleting a root folder sends its content to the root', async () => {
    const { service, folders, rolls } = setup();
    folders.rows.push(
      savedRollFolderPo({ id: CURA_ID, name: 'Cura', nameKey: 'cura', parentId: MAGIAS_ID }),
    );
    rolls.rows.push(savedRollPo({ folderId: MAGIAS_ID }));

    await service.remove(BIA, MAGIAS_ID);

    expect(folders.rows.map(({ parentId }) => parentId)).toEqual([null]);
    expect(rolls.rows[0]?.folderId).toBeNull();
  });

  it('the spectator is refused before any read', async () => {
    const { service } = setup();

    await expect(service.list(DUDA)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });
});
