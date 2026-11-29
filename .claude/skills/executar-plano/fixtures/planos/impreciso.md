# Plano: caminhos pela metade

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Pasta com ponto

**Depende de:** nenhuma
**Arquivos:** `.claude/skills/notes/driver.mjs`, `../fora/do-repo.ts`

1. Implementar

### Fase 2 — Nome solto

1. `/testar server/src/modules/data-export "exportação"` → cenários no spec do mapper
2. Rodar os specs
3. Implementar em `server/src/modules/data-export/data-export.mapper.ts`, `campaign-export.dao.ts` e `direct-messages/direct-message.dto.ts`, com `pnpm lint`
4. Rodar e ver passar
5. Atualizar `docs/context/data-export.md`

### Fase 3 — Outro workspace, depois da imprecisa

1. `/testar client/src/features/z "z"` → `client/test/features/z/z.spec.tsx`
2. Rodar o spec
3. Implementar `client/src/features/z/z.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`
