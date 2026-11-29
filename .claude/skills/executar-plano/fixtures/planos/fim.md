# Plano: o que roda no fim

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Fluxo no navegador

1. `/testar e2e/test "fluxo"` → `e2e/test/notes-flow.spec.ts`
2. Rodar `pnpm test:e2e`
3. Ajustar `client/src/features/notes/notes-panel.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/ci/e2e.md`

### Fase 2 — E2E pelo título

1. `/testar client/src/features/notes "painel"` → `client/test/features/notes/notes-list.spec.tsx`
2. Rodar o spec
3. Ajustar `client/src/features/notes/notes-list.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`
