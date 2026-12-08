# `combat:rollInitiative` — o server rola a iniciativa

O jogador (ou o mestre) pede; o server monta a expressão, rola pela física, grava o total e publica. Total não forjável, sem meia-operação: não há rolagem publicada sem a iniciativa gravada, nem iniciativa gravada sem a rolagem. A fase em que isso acontece: [`fase-de-iniciativa.md`](fase-de-iniciativa.md).

## Comando

`combat:rollInitiative` `{ actionId, campaignId, sceneId?, rolls: [{ combatantId, modifier }] }` (1 a 64 itens, `combatantId` sem repetir, `modifier` aparado até 100; DTO `rollInitiativeCommandDto` em `combat.dto.ts`). Ack `{ ok: true, version }`.

- **Quem**: o mestre rola qualquer entrada, a qualquer hora (rerrola). O jogador só as entradas que roda (`requireEntryControl` do `combat.bo.ts`) e só **em branco** (`initiative === null`; 0 conta como valor). Espectador → `FORBIDDEN`. Vale com a regra da mesa ligada ou desligada.
- **O que**: `initiativeExpressionOf(fórmula da mesa, modificador)` do game-core (fórmula `1d20` + `5+1d6` → `1d20+5+1d6`; modificador vazio = a fórmula sozinha). A fórmula vem de `CampaignsDao.initiativeRulesOf` a cada comando (mesa sem linha → `1d20`).
- **Rótulo**: `Iniciativa · <nome>` — o `name` da entrada; senão os tokens em ordem de nome (`Goblin e mais 1`, a leitura do tracker); sem nome nenhum, só `Iniciativa`. Cortado em 40 com `…` (o teto do `diceRollLabelDto`).
- **Quem vê**: `public`; `masters` quando **todos** os tokens da entrada estão escondidos (o critério do véu). Numa entrada mista o rótulo só cita os tokens à vista, para o escondido não vazar o nome.
- **Caixa dos dados**: `aspect` fixo de 16/9 (`INITIATIVE_ROLL_ASPECT` no service): o comando não traz a janela de quem rola.

## Camadas

- `initiative-dice.port.ts` — `InitiativeDicePort.prepare(userId, { campaignId, label, parts: [{ label: null, expression }], visibility, aspect })` → `{ total, publish() }`. O `DiceService` do módulo de dados cumpre por estrutura; o combate nunca importa o service dos dados.
- `initiative-roll.bo.ts` — `InitiativeRollBo(access, combate, fórmula)`: `plan(rolls, labels)` → `PlannedInitiativeRoll[]` `{ combatantId, expression, label, visibility }` (decide **todos** os itens antes de qualquer dado; `InitiativeLabels` = `{ entryNames, tokens: { tokenId, name, hidden }[] }`); `initiativeOf(combatantId, total)` (fora de ±999 → `INVALID_INITIATIVE`).
- `initiative-roll.service.ts` — `InitiativeRollService.roll(userId, campaignId, { sceneId?, rolls })` → versão. Membro e fórmula antes da trava; dentro do `inLockedGrid` (trava da cena, **uma** versão): lê o combate, os controladores (`controlOfScene`) e os nomes só das entradas pedidas (`findManyInScene`), decide pelo BO, `dice.prepare` item a item (a física corre dentro da trava, ~15 ms por onda), confere todos os totais, grava cada `setInitiative`. Depois do commit: `publish()` de cada rolagem (contadores da conta + `dice:rolled`/`dice:rolledSecretly`) e **um** `combat:updated` com o corte do véu (`combatEventSeenBy`). Não sincroniza ciclos de rodada (a iniciativa não muda quem está no combate).
- `combat.plugin.ts` — `createCombatModule({ …, initiativeDice })` → `{ service, initiativeRoll }`; transação própria só com `ScenesDao`, `TokensDao` e `CombatDao`.
- Fiação (`build-app.ts`): `wireDice` roda **antes** do combate e devolve `{ rolls, rate }` (`DiceWired`); `rolls` vira o `initiativeDice` do combate e `rate` o `diceRate` do board.
- Borda (`board.gateway.ts`): `bind` (não `mutate`) para gastar **uma** ficha do `DICE_RATE` por comando, antes da fila da mesa (uma rajada na fila não recarrega o balde), além da do `BOARD_RATE` do `onCommand`; estourado → `RATE_LIMITED` com `retryAfterSeconds`.

## Recusas

| Código                    | Quando                                                                              |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `COMBAT_NOT_ACTIVE`       | grid sem combate                                                                    |
| `COMBATANT_NOT_FOUND`     | entrada de outro combate (inclusive de outra mesa)                                  |
| `FORBIDDEN`               | espectador; jogador numa entrada que não roda (cita o token)                        |
| `INITIATIVE_ALREADY_SET`  | jogador numa entrada que já tem valor (cita entrada e valor)                        |
| `INVALID_DICE_EXPRESSION` | modificador ilegível ou com dado da mesa (`dF`), a mensagem do game-core; nada rola |
| `INVALID_INITIATIVE`      | total fora de ±999; nada grava nem publica                                          |
| `RATE_LIMITED`            | 7ª de uma rajada (o balde dos dados), com `retryAfterSeconds`                       |

Qualquer recusa → nada rola (a recusa do BO vem antes do primeiro `prepare`), nada grava (a transação desfaz) e nada é publicado (o `publish` só roda depois do commit).
