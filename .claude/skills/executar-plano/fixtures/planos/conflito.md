# Plano: arquivos disputados

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Evento A

1. `/testar server/src/modules/a "a"` → `server/test/modules/a/a.service.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/a/a.service.ts` e registrar em `server/src/realtime/board.gateway.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/server.md`

### Fase 2 — Evento B

1. `/testar server/src/modules/b "b"` → `server/test/modules/b/b.service.spec.ts`
2. Rodar o spec
3. Implementar `server/src/modules/b/b.service.ts` e registrar em `server/src/realtime/board.gateway.ts`
4. Rodar e ver passar
5. Atualizar `docs/context/server.md`

### Fase 3 — Tela C

1. `/testar client/src/features/c "c"` → `client/test/features/c/c.spec.tsx`
2. Rodar o spec
3. Implementar `client/src/features/c/c.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`

### Fase 4 — Tela C, de novo

**Depende de:** nenhuma

1. `/testar client/src/features/c "c de novo"` → `client/test/features/c/c-again.spec.tsx`
2. Rodar o spec
3. Ajustar `client/src/features/c/c.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`
