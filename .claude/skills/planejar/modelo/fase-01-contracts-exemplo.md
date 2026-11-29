# Fase 1 — Contrato da entrada do diário

**Depende de:** nenhuma
**Arquivos:** `packages/contracts/src/journal/journal-entry.dto.ts`, `packages/contracts/src/index.ts`, `packages/contracts/test/journal/journal-entry.dto.spec.ts`

**Objetivo:** o DTO da entrada do diário existe e recusa o que não cabe.

1. `/testar packages/contracts/src/journal "a entrada aceita título e texto e recusa o vazio"` → `packages/contracts/test/journal/journal-entry.dto.spec.ts` com os cenários: feliz: título de 1 a 80 caracteres e texto → passa; borda: título com 80 → passa, com 81 → recusa citando o tamanho; erro: campo a mais → recusa (schema estrito) (camada: contracts)
2. Rodar `pnpm exec vitest run packages/contracts/test/journal/journal-entry.dto.spec.ts` e confirmar que falha pela asserção, não por `import` quebrado
3. Implementar em `packages/contracts/src/journal/journal-entry.dto.ts` e exportar em `packages/contracts/src/index.ts`: o schema Zod estrito e o tipo inferido
4. Rodar `pnpm exec vitest run packages/contracts/test/journal/journal-entry.dto.spec.ts` e ver passar; refatorar se necessário; driver do `/testar` no alvo (`--min aviso`) sem achado novo; `pnpm lint && pnpm typecheck`
5. Atualizar `docs/context/contracts.md`: o DTO novo na lista da área
