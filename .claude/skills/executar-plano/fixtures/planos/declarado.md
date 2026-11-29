# Plano: painel de notas

> **Status:** em execução

## Fases

### Fase 1 — Regra da nota

**Depende de:** nenhuma
**Arquivos:** `packages/game-core/src/note-order.ts`, `packages/game-core/test/note-order.spec.ts`, `packages/game-core/src/index.ts`

**Objetivo:** a ordem das notas.

1. `/testar packages/game-core/src "ordem"` → `packages/game-core/test/note-order.spec.ts`
2. Rodar o spec
3. Implementar em `packages/game-core/src/note-order.ts` e também tocar `client/src/lib/ignored-by-declaration.ts`
4. Rodar e ver passar; `pnpm bench` antes e depois
5. Atualizar `docs/context/game-core.md`: a regra

### Fase 2 — Painel

**Depende de:** nenhuma
**Arquivos:** `client/src/features/notes/`

**Objetivo:** o painel das notas.

1. `/testar client/src/features/notes "painel"` → `client/test/features/notes/notes-panel.spec.tsx`
2. Rodar o spec
3. Implementar a tela
4. Rodar e ver passar
5. Atualizar `docs/context/game-core.md` e `docs/context/client.md`: o painel

### Fase 3 — Revisão manual

**Depende de:** 1, 2
**Arquivos:** nenhum de produção

**Objetivo:** ler tudo.

1. Ler os arquivos
