# Fase 1 — Contrato do marcador

**Objetivo:** o DTO do marcador existe.

1. `/testar packages/contracts/src/board "marcador"` → `packages/contracts/test/board/target-mark.dto.spec.ts` com os cenários: feliz; borda; erro (camada: contracts)
2. Rodar `pnpm exec vitest run packages/contracts/test/board/target-mark.dto.spec.ts` e confirmar que falha pela asserção
3. Implementar em `packages/contracts/src/board/target-mark.dto.ts` e `packages/contracts/src/index.ts`: o DTO (ver `docs/context/contracts/tabuleiro.md`)
4. Rodar e ver passar; `pnpm lint && pnpm typecheck`
5. Atualizar `docs/context/contracts/tabuleiro.md`: o DTO novo
