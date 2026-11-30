# Explorações (névoa explorada)

O que cada jogador já viu de um grid fica salvo no server, por **grid × conta**, como um mapa de bits em 1/4 de casa. O client do jogador desenha esse "explorado" escurecido e sem cor, em vez de preto. A regra do formato (mapa, faixas, união, diferença, recorte) é do game-core ([`game-core/visao-e-luz.md`](game-core/visao-e-luz.md), `explored-map.vo.ts`); o contrato está em [`contracts/tabuleiro.md`](contracts/tabuleiro.md); a chave `rememberExplored` da cena, em [`board.md`](board.md); o client, em [`client/explored-fog.md`](client/explored-fog.md).

## Regras de negócio

- Só o **jogador** explora: o client dele manda as faixas que os tokens dele veem agora (`fog:explore`) e o server une. O mestre e o espectador já veem tudo e nunca mandam (`FORBIDDEN`, ação `explore as master or spectator`).
- O grid só lembra com a visão ligada (`dark` ou `daylight`) **e** `rememberExplored: true`; senão `EXPLORATION_OFF`, citando o modo e a chave.
- Só o mestre (dono ou co-mestre, papel `master`) apaga: a memória de **um** jogador (`userId`) ou de **todos** (`null`). Um `userId` que não é jogador da mesa (mestre, espectador, fora dela) → `PLAYER_NOT_FOUND`, citando o id. Na tela, pelo "Apagar o que foi visto…" do "Configurar cena" ("De quem": todos ou um jogador; [`client/explored-fog.md`](client/explored-fog.md)).
- União e apagar são **idempotentes**: nenhuma versão de grid sobe (como o ping). Cada um persiste antes de publicar e só publica depois do commit.
- O evento `fog:explored` leva **só as faixas novas** (`newRunsOf`); faixa repetida ou toda fora do grid não grava nem publica. Mais que `EXPLORED_RUNS_MAX` (20 000) faixas novas saem em vários eventos (cada um é união: a ordem não importa).
- A memória não é segredo: o snapshot e os eventos vão para todo o grid (o mapa já chega inteiro ao jogador).
- A linha gravada antes de a cena mudar de tamanho é lida já recortada (ou completada) a partir do canto superior esquerdo (`resizedMap`); a próxima gravação regrava no tamanho novo.

## Tabela `scene_explorations`

PO em `server/src/modules/explorations/explorations.po.ts` (migração `0133`): PK (`scene_id`, `user_id`), as duas FK em cascade (apagar o grid ou a conta apaga a memória), índice `scene_explorations_user_id_idx` em `user_id` (a PK começa pela cena; sem ele, apagar a conta varre a tabela, e o `foreign-key-indexes.spec.ts` recusa), `width`/`height` em subcasas (o tamanho na hora de gravar), `bits` (`bytea` ↔ `Uint8Array` por custom type: o drizzle 0.45 não tem `bytea`), `updated_at`. No máximo 400 × 400 subcasas = 20 KB.

## Estrutura (server)

`server/src/modules/explorations/`:

- `explorations.dao.ts` — `ExplorationsDao(db | tx)`:
  - `listOfScene(campaignId, sceneId)` — as linhas do grid, com `join` em `scenes` pela campanha (grid de outra mesa não lê nada, §2.6), em ordem de `user_id`.
  - `findForUpdate(empty)` — `INSERT … ON CONFLICT DO NOTHING` da linha vazia e depois `SELECT … FOR UPDATE`: duas primeiras explorações da mesma conta esperam uma pela outra em vez de uma sobrescrever a outra. Só no DAO do `tx`.
  - `upsert(linha)` — `ON CONFLICT (scene_id, user_id) DO UPDATE` de `width`, `height`, `bits` e `updated_at = now()`.
  - `deleteOfScene(sceneId, userId | null)` — apaga um jogador ou todos do grid; devolve quantas linhas foram.
- `explorations.mapper.ts` — `exploredMapOfRow(linha, { widthCells, heightCells })` (linha → `ExploredMap` do tamanho atual, pelo `resizedMap` quando difere), `toExplorationPo(sceneId, userId, mapa)`, `toExploredOfUserDto(userId, mapa)` (pelo `runsOfMap`), `toExploredRunDtos(faixas)`.
- `explorations.bo.ts` — `ExplorationRulesBo(access)`: `requireExplorer(grid)`, `requireEraser()`, `requireErasedPlayer(userId, papel | null)`.
- `explorations.service.ts` — `ExplorationsService({ members, transaction, explorations, publisher })`:
  - `explore(userId, campaignId, { sceneId?, runs })` — `viewerAccessOf` → numa transação: `findGridInCampaign` (sem trava na cena; a trava é a da linha) → `reachedGridOf` (grid fora do alcance ou de outra mesa → `SCENE_NOT_FOUND`) → BO → `findForUpdate` → `mapWithRuns` → nada novo: sai sem gravar; senão `upsert` → depois do commit, `publisher.explored({ campaignId, sceneId, userId, runs })` com as faixas novas.
  - `reset(userId, campaignId, { sceneId?, userId })` — `memberAccessOf` → `requireEraser` → numa transação: grid alcançado → (com `userId`) o assento dele por `findMembership` → `requireErasedPlayer` → `deleteOfScene` → depois do commit, `publisher.explorationReset({ campaignId, sceneId, userId })`.
  - `exploredOfScene(campaignId, { id, widthCells, heightCells })` → `ExploredOfUserDto[]` do snapshot, sem os jogadores cuja memória ficou vazia no tamanho atual. Quem chama já alcançou o grid.
- `exploration-publisher.port.ts` — `ExplorationPublisher { explored(FogExploredEventDto), explorationReset(FogExplorationResetEventDto) }`.
- `explorations.error.ts` — `ExplorationError` (`EXPLORATION_OFF`, `PLAYER_NOT_FOUND`): `ExplorationOffError(sceneId, visionMode, rememberExplored)`, `PlayerNotFoundError(campaignId, userId)`.

- `explorations.plugin.ts` — `createExplorationsModule({ db, members, publisher })` → `{ service }`: a transação dá `ScenesDao`, `CampaignMembersDao` (o assento do apagado, lido fresco, não o lembrado) e `ExplorationsDao` do `tx`; o `listOfScene` do snapshot usa o `ExplorationsDao(db)`. Montado no `wireRealtime` de `server/src/app/build-app.ts` e entregue ao `createBoardModule` como `explorations`.

## Borda, eventos e snapshot

- **Comandos** em `server/src/modules/board/fog-commands.ts` (`bindFogCommands(socket, bind, { explorations })`, registrado pelo `board.gateway.ts`): `fog:explore` (`exploreCommandDto`) e `fog:resetExplored` (`resetExploredCommandDto`), validados na borda, autor da conexão, ack `{ ok: true }` sem versão. Os dois passam pelo `bind`, **fora da fila da mesa**: nenhuma versão de grid sobe e a trava da linha do jogador já ordena duas gravações da mesma memória. O peso no balde é o genérico do `command-weight.ts` (1 até 4 000 faixas; o teto de 20 000 custa 6).
- **Erros no ack**: `ExplorationError` entra no `isKnown` do `board-command-edge.ts`, com texto público `EXPLORATION_OFF` ("This scene does not remember what was seen") e `PLAYER_NOT_FOUND` ("That person is not a player of this table").
- **Eventos** pelo `SocketIoExplorationPublisher` (`server/src/infrastructure/exploration-publisher/`): `fog:explored` e `fog:explorationReset` para a sala do grid inteira (`sceneRoom(campaignId, sceneId)`), quem mandou incluído; a memória não é segredo e o espectador segue ao vivo.
- **Snapshot**: o `BoardService.snapshotFor` lê `exploredOfScene(campaignId, grid)` **depois** da transação de snapshot (segurar a conexão dela pedindo outra ao pool poderia esgotá-lo; uma união ou apagar no meio chega pelos eventos) e o `board.mapper.ts` põe em `explored`, igual para todo leitor.

## Testes

- Unit: `server/test/modules/explorations/` — `explorations.bo.spec.ts`, `explorations.mapper.spec.ts`, `explorations.service.spec.ts` (DAO e transação por `ExplorationsDaoFake`/`ExplorationTransactionFake` em `server/test/support/explorations-fakes.ts`; publicador por `FakeExplorationPublisher` em `server/test/support/fake-exploration-publisher.ts`, que grava os eventos e escreve `publish` no diário compartilhado).
- Integração: `server/test/integration/explorations-dao.spec.ts` — `bytea` ida e volta, `upsert` sobrescreve, `findForUpdate` cria a vazia e mantém a salva, `deleteOfScene` de um e de todos sem tocar outro grid, `listOfScene` por outra mesa não lê nada.
- Integração: `server/test/integration/explorations.spec.ts` (Socket.IO real) — a Bia explora e o mestre e o espectador ouvem o id dela, e o `board:sync` traz a memória; repetir não publica; `userId` no payload → `INVALID_BODY`; mestre explorando e Bia apagando → `FORBIDDEN`; apagar a Bia mantém o Caio; apagar todos → `userId: null` e `explored: []`; grid sem lembrar → `EXPLORATION_OFF`; a Bia na Quelm com o grid de Vharn → `SCENE_NOT_FOUND`, Vharn não ouve nada e o snapshot da Quelm não traz a memória de Vharn. O `ExploredOfSceneFake` (mesmo arquivo de fakes) serve o `board.service.spec.ts`.

## Armadilhas

- O driver do `/desenvolver-server` acusa `identidade-do-payload` em `command.userId`: no reset o `userId` do comando é o **alvo**, não quem pede. O parâmetro do service se chama `erase` para o achado não ser falso positivo; quem pede continua vindo da conexão.
