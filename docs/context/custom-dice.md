# Dados personalizados

Os dados do sistema da mesa (Fate, Lork, Assimilação, Genesys): faces com rótulo, imagem opcional e até duas opções de símbolos com quantidade e valor, sobre as formas d4–d20 que já existem (a física não muda). A regra pura mora no game-core ([`game-core/dados.md`](game-core/dados.md)); os DTOs do catálogo, os limites e o `maxCustomDice` no contracts ([`contracts/dados.md`](contracts/dados.md)).

## Tabelas (`server/src/modules/custom-dice/custom-dice.po.ts`, migração `0135_custom_dice`)

| Tabela                   | Colunas                                                                                                                                                                          | Restrições                                                                                                                              |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `custom_die_symbols`     | `id`, `campaign_id` (cascade, indexado), `name`, `color`, `cancels_symbol_id` (→ a própria tabela, `set null`, indexado: apagar um símbolo procura quem o anulava), `created_at` | único (`campaign_id`, `lower(name)`); CHECK da cor: nome do `MEMBER_COLOR_NAMES` ou `#rrggbb` (`paletteOrHexSql`)                       |
| `custom_dice`            | `id`, `campaign_id` (cascade, indexado), `code`, `name`, `shape` (text), `faces` (`jsonb`, `CustomDieFaceDto[]`), `created_at`, `updated_at`                                     | único (`campaign_id`, `lower(code)`); CHECK `shape IN ('d4','d6','d8','d10','d12','d20')` (texto, não enum: forma nova não recria tipo) |
| `custom_die_face_assets` | `custom_die_id` (→ `custom_dice`, cascade), `asset_id` (→ `assets`, cascade, indexado)                                                                                           | PK (`custom_die_id`, `asset_id`); é a FK que segura a imagem da face na varredura                                                       |

- As faces vão inteiras no `jsonb`: o dado é lido e gravado inteiro; a única consulta dentro dele é o uso de um símbolo.
- O par de anulação guarda uma direção (`cancels_symbol_id`); a regra de que vale nos dois sentidos e de que é da mesma mesa é do BO (o game-core `requireSymbolPairs`). Apagar o símbolo só desfaz o par de quem o anulava.
- A mesma migração recria o tipo `asset_purpose` com `die_face` (`CREATE TYPE …_v2` → `ALTER COLUMN … USING purpose::text::…_v2` → `DROP` → `RENAME`), pela armadilha do `ADD VALUE` na mesma transação ([`combat.md`](combat.md), Armadilhas).

## DAO (`custom-dice.dao.ts`, `CustomDiceDao(db | tx)`)

- Dados: `insertDie(campaignId, { code, name, shape, faces })`, `listOf(campaignId)` (por `created_at`, `id`), `updateDie(campaignId, id, { name?, faces? })` (põe `updated_at = now()`; de outra mesa → `undefined`), `deleteDie(campaignId, id)` → `boolean` (as linhas de `custom_die_face_assets` saem pela cascata).
- Plano: `countOf(campaignId)` e `rankOf(campaignId, id)` por (`created_at`, `id`), o molde do `requireEditable` (dado de outra mesa conta 0).
- Imagens: `setFaceAssets(dieId, assetIds)` apaga e regrava o conjunto (repetidos contam uma vez); chamar na transação que gravou o dado, com o dado já conferido na mesa.
- Símbolos: `symbolsOf(campaignId)`, `insertSymbol`, `updateSymbol(campaignId, id, { name, color, cancelsSymbolId })` (inteiro; de outra mesa → `undefined`), `deleteSymbol` → `boolean`.
- `diceUsingSymbol(campaignId, symbolId)` → os nomes dos dados da mesa com alguma face que dá o símbolo, em qualquer opção (contenção `faces @> [{options:[{symbols:[{symbolId}]}]}]`): o que a recusa `SYMBOL_IN_USE` cita.
- Isolamento: toda leitura e escrita filtra por `campaign_id`, menos `setFaceAssets`, que recebe um dado já conferido.

## Catálogo da mesa (HTTP, `custom-dice.routes.ts`)

Rotas sob `/api`, todas com sessão; a mesa vem da rota (o `campaignId` no corpo → 400 `INVALID_BODY`, pedidos estritos), o autor da sessão. Id malformado = 404 como o de outra mesa.

| Rota                                                          | Quem                            | Saída / erros                                                                                                                                                                                |
| ------------------------------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /campaigns/:campaignId/custom-dice`                      | todo membro, espectador incluso | 200 `customDiceCatalogDto` (`planLocked` pela ordem) · 404 `CAMPAIGN_NOT_FOUND` a quem não é da mesa                                                                                         |
| `POST /campaigns/:campaignId/custom-dice`                     | mestre, co-mestre               | 201 `customDieDto` · 403 `FORBIDDEN`/`PLAN_LIMIT` `room` · 409 `CUSTOM_DIE_CODE_TAKEN` · 400 `INVALID_CUSTOM_DIE` (mensagem do game-core) / `CUSTOM_DICE_LIMIT` (50) · 404 `ASSET_NOT_FOUND` |
| `PATCH /campaigns/:campaignId/custom-dice/:customDieId`       | mestre, co-mestre               | 200 `customDieDto` · 404 `CUSTOM_DIE_NOT_FOUND` · 403 `PLAN_LIMIT` `readOnly` no excedente · 400 `INVALID_CUSTOM_DIE`                                                                        |
| `DELETE /campaigns/:campaignId/custom-dice/:customDieId`      | mestre, co-mestre               | 204 (passa no excedente) · 404 `CUSTOM_DIE_NOT_FOUND`                                                                                                                                        |
| `POST /campaigns/:campaignId/custom-dice/symbols`             | mestre, co-mestre               | 201 `customDieSymbolDto` · 409 `SYMBOL_NAME_TAKEN` · 400 `SYMBOL_LIMIT` (30) / `INVALID_SYMBOL_PAIR`                                                                                         |
| `PATCH /campaigns/:campaignId/custom-dice/symbols/:symbolId`  | mestre, co-mestre               | 200 (trocado inteiro) · 404 `SYMBOL_NOT_FOUND` · 409 `SYMBOL_NAME_TAKEN` · 400 `INVALID_SYMBOL_PAIR`                                                                                         |
| `DELETE /campaigns/:campaignId/custom-dice/symbols/:symbolId` | mestre, co-mestre               | 204 · 409 `SYMBOL_IN_USE` com `usedByDice` (nomes dos dados, no `apiErrorDto`) · 404                                                                                                         |

- Jogador → 403 `FORBIDDEN`; espectador lê e não escreve; o co-mestre é o papel `master` que não é dono.
- `withPlanLimitReply` no `setErrorHandler`: o `PLAN_LIMIT` responde 403 com `planLimit`.

## Regra e serviço

- `CustomDiceBo({ campaignId, dice, symbols })` (o catálogo lido sob a trava, sem I/O): `requireManager(access, ação)` (estático, `requireMaster`), `requireDie(rascunho)` (o `requireCustomDie` do game-core; `RangeError` → `INVALID_CUSTOM_DIE` com a mensagem do domínio; símbolo de outra mesa cai como "unknown symbol"), `requireFreeCode` e `requireFreeSymbolName` (sem caixa e aparado; o próprio símbolo pode manter o nome), `requireDieRoom` (50) e `requireSymbolRoom` (30), `dieOf(id)` → `{ die, rank }` (rank = posição na lista por `created_at, id`), `symbolOf`, `pairWrites(símbolo, cancels)` e `requireFaceImages(faces, achados)` → os ids (só `die_face` **desta** mesa; senão `ASSET_NOT_FOUND`). `toCoreSymbol` (PO → `CustomDieSymbol` do game-core) e `faceImageIdsOf` moram no BO.
- **Par recíproco**: `pairWrites` devolve os outros símbolos a regravar — o novo parceiro passa a apontar de volta, o antigo para de apontar — e confere a lista final pelo `requireSymbolPairs`. Parceiro de outra mesa, o próprio símbolo ou um já pareado com um terceiro → `INVALID_SYMBOL_PAIR` (nunca desfaz o par alheio sozinho).
- `CustomDiceService` (`members`, `read`, `transaction`, `publisher`, `clock`): `catalog` lê sem trava (`findOwnerPlan` + `listOf` + `symbolsOf`); toda escrita confere o papel **antes** da trava, trava a mesa por `lockWithOwner` (plano lido na trava), monta o BO, grava, relê o catálogo na mesma transação e, depois do commit, publica `customDice:changed` à `campaignRoom` com a lista inteira. Criar: `PlanLimitsBo.requireRoom('customDice', …)` antes do teto técnico; editar: `requireEditable('customDice', rank, …)`; apagar passa sempre. Faces trocadas regravam o conjunto de `setFaceAssets` (imagem que nenhuma face mostra vira solta para a varredura); dado novo sem imagem não grava linha.
- `customDice` é `PlanEditableResource` (`plan-limits.bo.ts`); o `planLocked` do catálogo vem do `isReadOnly` pela posição.
- Publisher: `CustomDicePublisherPort.customDiceChanged` → `SocketIoCustomDicePublisher` (`server/src/infrastructure/custom-dice-publisher/`); o evento entrou no `TableServerEvents` do contracts. Plugin `createCustomDiceModule({ db, members, publisher, clock })` → `{ service, plugin }`, registrado no `build-app.ts` (o publisher sai das `RealtimeOutlets` como `customDice`).

## Imagem da face

Finalidade `die_face` no pipeline de assets: quadrada no centro (`SQUARE_PURPOSES` do `frameFor`), até 128 px (`ASSET_MAX_SIDE`), nunca animada (GIF vira o 1º quadro). Formatos em [`assets/formatos.md`](assets/formatos.md); a FK `custom_die_face_assets.asset_id` está no `ASSET_FOREIGN_KEYS` da varredura ([`assets/cota-e-varredura.md`](assets/cota-e-varredura.md)).

## Testes

- `server/test/integration/custom-dice-dao.spec.ts`: lista e faces, código e nome únicos sem caixa, CHECK da forma e da cor, isolamento entre mesas (ler, editar, apagar, contar, ranquear, uso do símbolo), troca do conjunto de imagens, imagem em uso fora da varredura e solta dentro, cascata da mesa.
- `server/test/integration/custom-dice-migration.spec.ts`: banco da `0134` com assets mantém a finalidade de cada um; `die_face` gravável logo depois; banco vazio migrado de uma vez tem o tipo e as três tabelas.
- `server/test/modules/assets/asset-upload.bo.spec.ts`: 128 px, quadrado no centro, nunca anima.
- `server/test/modules/custom-dice/`: BO (papel, die do game-core, código e nome sem caixa, tetos, rank, par recíproco e recusas, imagens), mapper (`planLocked` por plano) e service (`CustomDiceHarness` em `test/support/custom-dice-fakes.ts`: grava antes de publicar, plano, excedente, mesa alheia, símbolo em uso).
- `server/test/integration/custom-dice.spec.ts`: evento ao vivo para o jogador, `FORBIDDEN`, espectador lê, código repetido, mensagem do domínio, `campaignId` no corpo, imagem de outra mesa, par nos dois símbolos, `SYMBOL_IN_USE` com nomes, isolamento entre mesas. `custom-dice-plan-limit.spec.ts`: Grátis 0, Lenda 20, Narrador com excedente só leitura e apagável, teto técnico 50.
