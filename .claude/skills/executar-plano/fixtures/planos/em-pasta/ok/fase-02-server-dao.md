# Fase 2 — Tabela e DAO

**Objetivo:** o banco guarda o marcador.

1. `/testar server/src/modules/target-marks "DAO"` → `server/test/integration/target-marks-dao.spec.ts` com os cenários: feliz; isolamento por campanha
2. Rodar `pnpm exec vitest run server/test/integration/target-marks-dao.spec.ts`
3. Implementar pelo `/desenvolver-server`: `server/src/modules/target-marks/target-marks.po.ts`, `server/src/modules/target-marks/target-marks.dao.ts`; `pnpm db:generate` → `server/drizzle/0131_target_marks.sql`; exportar em `server/src/database/schema.ts`, `server/src/database/schema.ts`.
4. Rodar e ver passar
5. Atualizar `docs/context/board.md` e `AGENTS.md`: a tabela nova
