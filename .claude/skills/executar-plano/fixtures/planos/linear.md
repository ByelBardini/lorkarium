# Plano: marcador de alvo

> **Status:** aguardando aprovação
> **Data:** 2026-11-01

## Contexto

Reaproveita `packages/game-core/src/distance.ts` e `@lorkarium/contracts`.

## Fases

### Fase 1 — Contrato do marcador

**Objetivo:** o DTO do marcador existe.

1. `/testar packages/contracts/src/board "marcador"` → `packages/contracts/test/board/target-mark.dto.spec.ts` com os cenários: feliz; borda; erro (camada: contracts)
2. Rodar `pnpm exec vitest run packages/contracts/test/board/target-mark.dto.spec.ts` e confirmar que falha pela asserção
3. Implementar em `packages/contracts/src/board/target-mark.dto.ts` e `packages/contracts/src/index.ts`: o DTO (ver `docs/context/contracts/tabuleiro.md`)
4. Rodar e ver passar; `pnpm lint && pnpm typecheck`
5. Atualizar `docs/context/contracts/tabuleiro.md`: o DTO novo

### Fase 2 — Tabela e DAO

**Objetivo:** o banco guarda o marcador.

1. `/testar server/src/modules/target-marks "DAO"` → `server/test/integration/target-marks-dao.spec.ts` com os cenários: feliz; isolamento por campanha
2. Rodar `pnpm exec vitest run server/test/integration/target-marks-dao.spec.ts`
3. Implementar pelo `/desenvolver-server`: `server/src/modules/target-marks/target-marks.po.ts`, `server/src/modules/target-marks/target-marks.dao.ts`; `pnpm db:generate` → `server/drizzle/0131_target_marks.sql`; exportar em `server/src/database/schema.ts`, `server/src/database/schema.ts`.
4. Rodar e ver passar
5. Atualizar `docs/context/board.md` e `AGENTS.md`: a tabela nova

### Fase 3 — E2E do marcador

**Objetivo:** o fluxo inteiro passa no navegador.

1. `/testar e2e/test "marcador"` → `e2e/test/target-mark.spec.ts`
2. Rodar `pnpm test:e2e`
3. Implementar o que faltar em `client/src/features/board/target-mark-layer.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/ci/e2e.md`: o spec novo no grupo
