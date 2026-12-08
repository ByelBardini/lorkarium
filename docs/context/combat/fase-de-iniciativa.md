# Fase "Rolando iniciativa"

Com "Jogadores rolam a própria iniciativa" ligado na mesa (`campaigns.players_roll_initiative`, ver [`../campaigns.md`](../campaigns.md)), o combate nasce sem vez e espera o mestre mandar "Começar rodada 1". Desligado, nada muda: o combate nasce com a vez na maior iniciativa.

## Dado

- Coluna `combats.rolling_initiative boolean not null default false` (migração `0137_combat_rolling_initiative`; os combates abertos antes dela ficam `false`). No DTO, `combatDto.rollingInitiative`. O véu do invisível (`combat-veil.mapper.ts`) não mexe nele: a vez nula sozinha não diz a fase, porque o véu já manda `currentCombatantId: null` a quem não vê a vez.
- `CombatDao.setPhase(combatId, { rollingInitiative, currentId })`: rodada 1, a fase e a vez num `UPDATE` só. O `start` do service grava a fase com ele logo depois do `CombatDao.start` (que nasce `false`), e o `beginRounds` também.

## Regra (`combat.bo.ts`)

- `openingTurnOf(entradas, { playersRoll })` → `CombatPhase`: ligado, `{ rollingInitiative: true, currentId: null }`; desligado, a vez no primeiro do `orderCombatants`.
- `CombatBo.beginRounds()` (só o mestre, senão `FORBIDDEN`): sem combate → `COMBAT_NOT_ACTIVE`; fora da fase → `INITIATIVE_PHASE_OVER` (`InitiativePhaseOverError`, cita o combate); senão a vez no primeiro da ordem, rodada 1 — quem ficou em branco já cai no fim pelo `orderCombatants`.
- `nextTurn` e `previousTurn` durante a fase → `ROLLING_INITIATIVE` (`RollingInitiativeError`, cita o combate e a ação): o primeiro turno sai só pelo `beginRounds`. No `nextTurn` a fase é conferida antes do `fromCombatantId` (senão sairia `TURN_ALREADY_CHANGED`, com a vez nula); no `previousTurn`, depois do `requireMaster`.
- `setInitiative(id, valor, { playersRoll })`: com a regra ligada, quem não é mestre leva `FORBIDDEN` (`set the initiative of entry <id>`, citando quem e a mesa), em qualquer fase; o mestre passa sempre. Desligada, como antes (`requireEntryControl`).

## Service e borda

- `CombatServiceDeps.initiativeRules` = `Pick<CampaignsDao, 'initiativeRulesOf'>` (o plugin monta um `CampaignsDao` sobre o `db`, fora da transação do grid). Lido **a cada comando** (`start`, `setInitiative`), sem cache: a troca do mestre vale no próximo comando. Mesa sumida → regra desligada (o `requireMember` recusa logo depois). O `combat:start` custa uma consulta a mais por isso (orçamento 19 no `query-budget.spec.ts`).
- `CombatService.beginRounds` (moment `roster` dos ciclos): grava pelo `setPhase` e publica `combat:turnChanged` `{ combat, conditionChanges: [] }` numa versão a mais — ninguém terminou turno, nenhuma condição desce. O `turnedCombat` sempre põe `rollingInitiative: false`: a vez só anda fora da fase.
- Gateway: `socket.on('combat:beginRounds', mutate(beginRoundsCommandDto, combat.beginRounds.bind(combat)))`, como os outros comandos do combate (o `combat:rollInitiative` entra do mesmo jeito). `INITIATIVE_PHASE_OVER` e `ROLLING_INITIATIVE` estão no `PUBLIC_MESSAGE` do `board-command-edge.ts` — código novo de erro de domínio sem linha ali sai como `INTERNAL_ERROR`.

## Testes

- Unit: `test/modules/combat/combat.bo.spec.ts` (describe "Rolando iniciativa"), `combat.service-initiative.spec.ts` (o `InitiativeRulesFake` de `test/support/combat-fakes.ts`, que conta as leituras), `combat.mapper.spec.ts`.
- Integração: `test/integration/combat-initiative-phase.spec.ts` (`useTokenTable`): `combat:started` com a fase para a mesa toda, `beginRounds` numa versão a mais, `board:sync` mostra a fase, jogador digitando → `FORBIDDEN`, `nextTurn` → `ROLLING_INITIATIVE` com a mensagem pública, segundo `beginRounds`, espectador, Quelm não ouve nada. O `PATCH` que liga a regra só passa com a mesa aberta (`CAMPAIGN_NOT_OPEN` antes do `session:join` do mestre).
