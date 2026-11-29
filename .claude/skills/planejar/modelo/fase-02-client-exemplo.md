# Fase 2 — Aba do diário

**Depende de:** 1
**Arquivos:** `client/src/features/journal/`, `client/test/features/journal/journal-tab.spec.tsx`

**Objetivo:** a aba do diário mostra as entradas da mesa, com os cinco estados das telas aprovadas.

1. `/testar client/src/features/journal "a aba lista as entradas e mostra vazio e erro"` → `client/test/features/journal/journal-tab.spec.tsx` com os cenários: feliz: duas entradas → a mais nova primeiro; vazio: nenhuma entrada → o texto da tela `#diario-vazio` e o botão "Escrever a primeira"; erro: a carga falha → "Tentar de novo" chama a carga outra vez; jogador → sem o botão de escrever (camada: componente)
2. Rodar `pnpm exec vitest run client/test/features/journal/journal-tab.spec.tsx --maxWorkers=4` e confirmar que falha pela asserção
3. Implementar em `client/src/features/journal/journal-tab.tsx`: a aba pelas telas do README (seção Telas), compondo `components/ui/` e os tokens, pelo `docs/context/client/interface.md`
4. Rodar o spec e ver passar; refatorar se necessário; driver do `/testar` no alvo sem achado novo; `pnpm lint && pnpm typecheck`
5. Atualizar `docs/context/client.md`: a aba nova e onde ela mora
