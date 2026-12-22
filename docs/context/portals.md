# Portals

Portais do tabuleiro: um **par** de pontas ligadas no mesmo grid, sempre ida e volta. Server em `server/src/modules/portals/`; DTOs em [`contracts/cena.md`](contracts/cena.md) (`portal.dto.ts`); a regra pura (tocar, entrar, chegar) em [`game-core/portais.md`](game-core/portais.md). Produto: `docs/spec.md` §3.2 e §3.9.

## Tabela (`portals.po.ts`, migração `0139_portals`)

- `portals`, **uma linha por par** (o par nasce, muda e some junto): `id`, `scene_id` (cascade, indexado), `name` (nulo = sem nome; o teto de 40 é do DTO), `color` (`text`, nome da `DRAWING_PALETTE` ou `#rrggbb`), `hidden` (padrão `false`; escondido, só os mestres sabem do par), `created_at`, e por ponta (`a_` e `b_`) `col`, `row`, `width`, `height` (`smallint`, casas inteiras a partir do canto superior esquerdo) e `image_asset_id` → `assets` (**set null**: sem a imagem, a ponta fica só com o anel).
- `CHECK portals_sides`: os quatro lados de 1 a 10. `CHECK portals_color_value`: `paletteOrHexSql`. Caber no grid e as pontas não se sobreporem é regra, não `CHECK` (`portalPairFits` do game-core): o grid pode encolher.
- Sem autor: só o mestre e o co-mestre configuram.
- Exportada no `server/src/database/schema.ts`; o `truncateAllTables` dos testes a inclui.
- A mesma migração **recria** o enum `asset_purpose` com `portal` (não usa `ADD VALUE`: ver Armadilhas do [`combat.md`](combat.md)).

## DAO (`portals.dao.ts`)

`PortalsDao(db | tx)`:

- `insert(row)` → `PortalPo`; `listOfScene(sceneId)` (ordem `created_at`, `id`); `countOfScene(sceneId)` (o `COUNT` do teto, sem ler os pares).
- `findInScene(sceneId, id)` → `RankedPortalPo` (a linha + `rank`: quantos pares do grid nasceram antes, por `created_at` e `id`, numa subconsulta da mesma leitura) ou `null`; `sceneRankOf(sceneId)` → quantos grids da mesa nasceram antes (o `rank` do plano `scenes`). Os dois contam **a partir de 0**, como o `PlanLimitsBo.requireEditable` espera: no Narrador (5) o 5º par, `rank` 4, é editável e o 6º, `rank` 5, é só leitura.
- `update(sceneId, id, conteúdo)` (troca o conteúdo inteiro, nunca o grid nem o `hidden`) e `setHidden(sceneId, id, hidden)` → a linha, ou `null` se o par não é do grid; `delete(sceneId, id)` → `boolean`.
- `copyScene(de, para)`: `INSERT … SELECT` de todos os pares (nome, cor, escondido, pontas e imagens), com ids novos. O `created_at` é copiado, e é ele que mantém a ordem.
- **Isolamento (§2.6):** toda leitura e toda escrita filtram por `scene_id`; o par de outro grid ou de outra mesa não é achado, alterado, escondido nem apagado. Quem chama já conferiu que o grid é da mesa da sessão.
- Tipos: `NewPortalPo` (sem `id` e `created_at`) e `PortalContentPo` (sem `id`, `scene_id`, `hidden` e `created_at`).

## Imagem da ponta

Finalidade `portal` do `POST /assets` e do link: até 512 px, sem corte, parada, só o mestre envia ([`assets/formatos.md`](assets/formatos.md)). As duas colunas estão no `ASSET_FOREIGN_KEYS`, então a varredura não solta imagem em uso ([`assets/cota-e-varredura.md`](assets/cota-e-varredura.md)).

## Regra (`portal-rules.bo.ts`)

`PortalRulesBo({ scene, limit, plan })`: `place({ a, b })` (ponta fora do grid → `OUT_OF_SCENE`; pontas que dividem casa → `PORTAL_ENDS_OVERLAP`, citando as duas áreas; a conta é o `portalPairFits` do game-core), `admit(quantos há)` (teto do plano → `PLAN_LIMIT` `portals`; teto técnico → `PORTAL_LIMIT`: na Lenda os dois são 20, e o plano não recusa), `requireConfigurable(rank do grid, rank do par)` e `requireSceneConfigurable(rank do grid)` (excedente → `PLAN_LIMIT` `readOnly`), `requireColor(cor, cor que o par já tem)` (hex novo sem cor própria no plano → `PLAN_LIMIT` `customColor`; o hex que já estava lá passa), `requireContent(id, expect, atual)` (`expect` diferente em qualquer campo do conteúdo → `STALE_UNDO`; o `hidden` não entra).

## Service (`portals.service.ts`)

`PortalsService.create | update | setHidden | delete(userId, campaignId, comando)`: `requireMaster` (mestre e co-mestre; jogador e espectador → `FORBIDDEN` antes de travar) → trava o grid do `sceneId` (ausente = o do grupo) → regra → grava → sobe **uma** versão → **depois do commit** publica. `create` devolve `{ version, createdIds }`; os outros, a versão.

- `create` e `update` conferem as imagens com o `requireAssetsOf` dos tokens: de outra mesa (ou de finalidade protegida) → `ASSET_NOT_FOUND`. A finalidade não precisa ser `portal`: qualquer imagem não protegida da mesa serve, embora o painel só mande a que ele mesmo enviou.
- `update` troca o conteúdo inteiro e mantém o `hidden`.
- `setHidden` num par que já está assim devolve a versão atual, sem gravar, subir versão nem publicar. Por isso não usa o `inLockedGrid`, que sempre sobe.
- **Livre no excedente:** esconder, mostrar e excluir, mesmo num grid além do plano. Só leitura: criar e editar.

Erros (`portals.error.ts`): `PORTAL_NOT_FOUND` (também para par de outro grid ou de outra mesa: distinguir vazaria quais ids existem), `PORTAL_LIMIT`, `OUT_OF_SCENE`, `PORTAL_ENDS_OVERLAP`, `NOT_ON_PORTAL` (só na travessia). `areaShown` escreve a ponta nas mensagens.

## Travessia (`portal-crossing.service.ts` e `portal-crossing.bo.ts`)

`PortalCrossingService.cross(userId, campaignId, { portalId, tokenIds, sceneId? })` → versão nova. Leva o grupo para a outra ponta, **tudo ou nada**, em uma versão. O client não diz de que ponta sai nem onde cai: o server lê os dois do tabuleiro. Na ordem, sob a trava do grid:

1. **O par:** de outro grid, inexistente ou **escondido para quem não é mestre** → `PORTAL_NOT_FOUND`, com a mesma mensagem. Vem antes dos tokens: qualquer outra recusa contaria que o par existe.
2. **Os tokens:** `tokensIn` (`TOKEN_NOT_FOUND`) e o `requireMove` de cada um, a mesma recusa do mover (`FORBIDDEN` para espectador, quem não controla e jogador com token fora da camada Tokens).
3. **A ponta** (`crossPortal`): todos na mesma ponta do par do comando; um fora, ou na outra → `NOT_ON_PORTAL` citando o token. O `touchedPortal` recebe **só esse par**: com todos, um token grande que encosta em dois responderia pelo outro.
4. **A chegada:** `portalArrival` do game-core, na ordem do comando. Ocupam lugar os outros tokens da camada Tokens (os que atravessam, não). Token invisível na saída também ocupa: quem chega cai ao lado. Parede limita a chegada, **inclusive a do mestre**; entre as pontas, nenhuma conta. Sem casa para todos → `NO_FREE_CELLS` (`NoFreeCellsError` dos tokens) com quantos faltaram, contados por bissecção (`fittingCountOf`).
5. Grava (`moveMany`), pausa as patrulhas e, **depois do commit**, publica `token:teleportedMany` `{ moves, patrolPauses? }`.

- Token em patrulha, atravessando ou parado na saída, conta onde está **agora** (`posedNowOf`), não na origem gravada.
- **O plano não é consultado:** par do excedente e grid só leitura atravessam.
- Véu e luzes veladas iguais aos do `moveMany`: o token invisível só chega a quem o vê, os demais recebem `board:advanced`. O evento não leva `portalId`: entregaria à mesa o par escondido que o mestre atravessou.
- As paredes vêm do `SceneWallsService` e vão ao game-core pela mesma referência (a memória é por identidade).

## Comandos (`board/portal-commands.ts`)

O `board.gateway.ts` só chama o `bindPortalCommands`; a fiação (`portals.plugin.ts`, balde e respostas dadas) é o `buildPortals` de `server/src/app/build-portals.ts`, com a **mesma** `SceneWallsService` dos tokens e das paredes: com outra, a parede recém-erguida não valeria na travessia. Todos passam pela borda e pela fila da mesa ([`board.md`](board.md)) e aceitam `sceneId`.

| Evento             | Quem            | Ack                                                                                                                              |
| ------------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `portal:create`    | mestre          | `{ ok: true, version, createdIds }` · `OUT_OF_SCENE` · `PORTAL_ENDS_OVERLAP` · `ASSET_NOT_FOUND` · `PORTAL_LIMIT` · `PLAN_LIMIT` |
| `portal:update`    | mestre          | `{ ok: true, version }` · as recusas do criar, menos `PORTAL_LIMIT` · `PORTAL_NOT_FOUND` · `STALE_UNDO`                          |
| `portal:setHidden` | mestre          | `{ ok: true, version }` · `PORTAL_NOT_FOUND`                                                                                     |
| `portal:delete`    | mestre          | `{ ok: true, version }` · `PORTAL_NOT_FOUND` · `STALE_UNDO`                                                                      |
| `portal:cross`     | quem pode mover | `{ ok: true, version }` · `PORTAL_NOT_FOUND` · `NOT_ON_PORTAL` · `NO_FREE_CELLS` · `TOKEN_NOT_FOUND` · `RATE_LIMITED`            |

Papel errado → `FORBIDDEN`. Para o jogador, par escondido e par inexistente dão o mesmo ack, texto incluído.

- **`actionId` repetido:** `AnsweredActions` (`src/realtime/answered-actions.ts`) devolve a primeira resposta, sem rodar de novo: atravessar duas vezes traria o token de volta. A chave é conta + mesa + evento + `actionId`; consulta **dentro** da fila; guarda só o que deu certo (a recusa pode ser tentada de novo), em memória, as últimas 1000 do server. Só os comandos de portal usam; os demais do tabuleiro não leem o `actionId`.
- **Balde da travessia:** `PORTAL_CROSS_RATE`, 4 de uma vez e 1 a cada 2 s por conexão, **além** do balde do tabuleiro, cobrado antes da fila. Recusar 64 tokens numa saída murada prende o event loop por 100 a 180 ms; no balde comum (20/s) uma conexão o ocuparia inteiro.
- **`board:sync`:** o campo `portals` sai do mesmo retrato (`portalsFor` no `BoardService`): o mestre recebe todos; jogador e espectador, só os visíveis.

## Quem recebe o quê

O service chama `BoardPublisherPort.portalChanged(PortalChange)`, com `kind` `created`, `updated`, `visibility` ou `deleted` (`wasHidden`). O corte mora em `server/src/infrastructure/board-publisher/portal-events.ts`, nas salas do grid, sempre com a mesma versão:

| Mudança          | Mestres          | Os demais        |
| ---------------- | ---------------- | ---------------- |
| cria visível     | `portal:created` | `portal:created` |
| cria escondido   | `portal:created` | `board:advanced` |
| edita visível    | `portal:updated` | `portal:updated` |
| edita escondido  | `portal:updated` | `board:advanced` |
| esconde          | `portal:updated` | `portal:deleted` |
| mostra           | `portal:updated` | `portal:created` |
| exclui visível   | `portal:deleted` | `portal:deleted` |
| exclui escondido | `portal:deleted` | `board:advanced` |

O `board:advanced` (`advanced-event.ts`, o mesmo do véu dos tokens) leva só grid, versão e hora: nada do par escondido sai para quem não é mestre.

## Testes

- De ponta a ponta, com mestre e jogador no navegador: `e2e/test/portals.spec.ts` ([`client/portals.md`](client/portals.md), Ponta a ponta).
- Unit em `server/test/modules/portals/` (BO, mapper e service), com `PortalsDaoFake` e `PortalTransactionRunnerFake` (`test/support/portals-fakes.ts`; o rank do par é a ordem de `rows`, o do grid é `sceneRanks`) e as fábricas `towerStairsPo`, `towerStairs` e `towerStairsOn` (`portals-factories.ts`). O `BoardPublisherFake` guarda `portalChanges`.
- Travessia: `portal-crossing.bo.spec.ts` e `portal-crossing.service.spec.ts`, com o `CrossingTransactionRunnerFake`; o `BoardPublisherFake` guarda `tokensTeleports`.
- Integração `portal-publisher.spec.ts`: o service e o publicador reais sobre Socket.IO, com mestre, jogador e espectador; cada linha da tabela acima, e cada um recebe só aquele evento; mais o `token:teleportedMany`, inteiro e cortado.
- Integração da borda: `portals.spec.ts` (ida e volta, corrida pela saída 1×1, parede nova em volta da saída, balde, sync por papel, permissão, isolamento da Quelm, payload inválido, `actionId` repetido, texto de cada recusa) e `portals-plan-limit.spec.ts` (6º par no Narrador; mesa que desceu para o Grátis). Helpers em `test/support/portals-live.ts` (`portalOn`, `tokenOnStairs`, `cross`, `portalsSeen`, `cellsOf`, `refusal`).
- Unit: `realtime/answered-actions.spec.ts`, `realtime/command-rate.bo.spec.ts` e o filtro do escondido em `modules/board/board.service.spec.ts`.
- Integração (Postgres e S3 descartáveis): `portals-dao.spec.ts`, `portals-migration.spec.ts` (mantém os assets antigos; o `schema.ts` não pede nada além das migrações) e `asset-sweep.spec.ts` (as duas pontas seguram a imagem).
