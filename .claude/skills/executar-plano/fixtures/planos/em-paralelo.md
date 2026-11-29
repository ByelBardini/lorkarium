# Plano: notas da mesa

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Contrato da nota

1. `/testar packages/contracts/src "nota"` → `packages/contracts/test/notes/note.dto.spec.ts`
2. Rodar o spec
3. Implementar `packages/contracts/src/notes/note.dto.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/contracts.md`

### Fase 2 — Server das notas

1. `/testar server/src/modules/notes "rotas"` → `server/test/integration/notes.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/notes/notes.service.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/notes.md`

### Fase 3 — Painel das notas

1. `/testar client/src/features/notes "painel"` → `client/test/features/notes/notes-panel.spec.tsx`
2. Rodar o spec
3. Implementar `client/src/features/notes/notes-panel.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`

### Fase 4 — Fluxo das notas no e2e

1. `/testar e2e/test "notas"` → `e2e/test/notes.spec.ts`
2. Rodar `pnpm test:e2e`
3. Nada de produção
4. Rodar e ver passar
5. Atualizar `docs/context/ci/e2e.md`
