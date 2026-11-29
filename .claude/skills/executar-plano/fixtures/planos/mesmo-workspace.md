# Plano: camadas do mesmo módulo

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Tabela das notas

1. `/testar server/src/modules/notes "PO"` → `server/test/integration/notes-dao.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/notes/notes.dao.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/notes.md`

### Fase 2 — Regra das notas

1. `/testar server/src/modules/notes "BO"` → `server/test/modules/notes/notes.bo.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/notes/notes.bo.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/notes.md`

### Fase 3 — Painel das notas

1. `/testar client/src/features/notes "painel"` → `client/test/features/notes/notes-board.spec.tsx`
2. Rodar o spec
3. Implementar `client/src/features/notes/notes-board.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`
