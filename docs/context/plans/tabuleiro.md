# Planos — tabuleiro

Onde cada comando do tabuleiro confere o plano (tokens, barras, formas, fases, aura, bloqueadores, patrulhas, luzes, portais). Hub: [`../plans.md`](../plans.md).

## Tabuleiro

- O `AddressedSceneRow` (`ScenesDao.lockInCampaign`, `shareInCampaign`, `findGridInCampaign`) traz `owner: { role, plan, lorkariumOwner }` pelo `join` em `users` na mesma consulta da trava (só a linha do grid fica travada). Todo comando do `inLockedGrid` lê os limites da mesa por `effectiveLimitsOf(locked.scene.owner)`, sem consulta a mais.
- Tokens: `TokenPlanBo` (`tokens/token-plan.bo.ts`, montado por `tokenPlanOf(scene)`) recusa `tokenBars`, `tokenForms`, `tokenBarPhases` ([`tokens/fases-da-barra.md`](../tokens/fases-da-barra.md)), `auraKind`, `sightBlockers` e `magicSight` (função: Narrador para cima) em `token:create`, `token:update`, `token:createMany` e `token:restyleMany`; patrulhas (`patrols`) no `TokenPatrolBo.start`; além do teto, barras e formas (pela posição) e a rota da patrulha rodando ficam só leitura; barras do SDK da ficha e do modelo pelo `SheetBarCreationBo(sheetId, limits)` e `giveManifestBars`. Detalhe em [`tokens/plano.md`](../tokens/plano.md).
- Luzes por cena (`lights`): `LightRulesBo({ scene, limit, plan }).admit`, e `requireConfigurable` (o grid ou a luz além do teto, `readOnly`) ([`lights.md`](../lights.md)).
- Pares de portais por grid (`portals` → `maxPortals`: Grátis e Apoiador 0, Narrador 5, Lenda 20 = `PORTALS_PER_SCENE_MAX`): `PlanLimitsBo.requireRoom('portals', …)` ao criar e `requireEditable('portals', rank, …)` ao editar. Na Lenda o teto é o técnico: o `PlanLimitsBo` cala e o 21º par fica para o erro técnico.
- Os limites ficam à mão de outra checagem do mesmo comando: `TokenPlanBo.limits` e `LightRulesBo.plan`.
- Provado em `server/test/integration/board-plan-limit.spec.ts`. Spec de integração de token, luz ou barra de ficha que passa da grade do `free` põe os donos em `amigo_do_dono` (`setAccountPlan`).
- Dar ficha a um personagem (`SheetsService.create`/`update` → `giveManifestBars`) passa os `limits` da trava da mesa no `ManifestBarsGift`: as barras do modelo param no teto do plano (`skippedBars`), como no token solto.
