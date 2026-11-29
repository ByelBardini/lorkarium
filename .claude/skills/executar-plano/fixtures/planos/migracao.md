# Plano: migrações separadas

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Só o PO

1. `/testar server/src/modules/notes "PO"` → `server/test/integration/notes-po.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/notes/notes.po.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/notes.md`

### Fase 2 — Só o SQL

1. `/testar server/drizzle "SQL"` → `server/test/integration/notes-migration.spec.ts`
2. Rodar o spec
3. Rodar `pnpm db:generate` e revisar `server/drizzle/0140_notes_index.sql`
4. Rodar e ver passar
5. Atualizar `docs/context/notes.md`

### Fase 3 — Nem um nem outro

1. `/testar server/src/modules/notes "service"` → `server/test/modules/notes/notes.service.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/notes/notes.service.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/notes.md`
