# Plano: fase sem arquivo no meio

> **Status:** aguardando aprovação

## Fases

### Fase 1 — Antes

1. `/testar client/src/features/one "um"` → `client/test/features/one/one.spec.tsx`
2. Rodar o spec
3. Implementar `client/src/features/one/one.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`

### Fase 2 — Conferência manual

1. Ler o que a fase 1 entregou e anotar

### Fase 3 — Depois

1. `/testar client/src/features/three "três"` → `client/test/features/three/three.spec.tsx`
2. Rodar o spec
3. Implementar `client/src/features/three/three.tsx`
4. Rodar e ver passar
5. Atualizar `docs/context/client.md`
