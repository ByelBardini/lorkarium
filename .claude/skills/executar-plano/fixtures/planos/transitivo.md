# Plano: dependência indireta

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Base

**Depende de:** nenhuma
**Arquivos:** `packages/game-core/src/a.ts`

### Fase 2 — Meio

**Depende de:** 1
**Arquivos:** `packages/game-core/src/b.ts`

### Fase 3 — Topo, de volta ao arquivo da base

**Depende de:** 2
**Arquivos:** `packages/game-core/src/a.ts`
