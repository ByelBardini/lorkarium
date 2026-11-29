---
name: planejar
description: Transforma um pedido em plano de implementação em pasta (README + um arquivo por fase, lido pelo /executar-plano). Pesquisa o mercado, entrevista pela árvore de decisões (uma pergunta por vez quando a resposta abre galho, sempre com recomendação), confere docs/context e o docs/spec.md para não repetir código, publica as telas com os componentes reais quando o pedido mexe em interface e entrega fases TDD para aprovação manual. Use quando o usuário pedir para planejar uma feature, planejar uma tela, montar um plano, ou planejar "a partir deste HTML".
argument-hint: [pedido] ou [caminho do HTML de exemplo] [descrição da tela]
allowed-tools: Read, Grep, Glob, WebSearch, WebFetch, AskUserQuestion, Write, Edit, Bash(date:*), Bash(ls:*), Bash(find:*), Bash(mkdir:*), Bash(pnpm:*), Bash(node:*), mcp__plugin_context7_context7__resolve-library-id, mcp__plugin_context7_context7__query-docs, mcp__claude-artifacts__publish_files, mcp__claude-artifacts__get_artifact
---

# planejar — Do pedido ao plano em pasta

O produto é uma pasta `docs/plans/<data>-<slug>/`: `README.md` (status, contexto, decisões, telas, índice das fases, fora do escopo) e um `fase-NN-<área>-<slug>.md` por fase, que é a sessão do `/executar-plano`. Quem executa a fase lê o README e o arquivo dela, e nada mais: tudo o que a fase precisa saber está num dos dois. Caminhos relativos à raiz do repositório.

Referências, carregadas só quando o galho pede:

- [`grill.md`](grill.md): a entrevista. **Sempre.**
- [`telas.md`](telas.md) e `docs/context/client/interface.md`: só se o pedido toca `client/`, `site/` ou `desktop/src/`.
- [`modelo/`](modelo/): o README e duas fases de exemplo, no formato que o driver lê. Copie a forma, nunca o conteúdo.

## Regras invioláveis

1. **Não implementa.** Nenhum código de produção, teste ou config. Escreve só a pasta do plano (as telas de mockup moram nela).
2. **Pergunta antes de escrever.** Nenhuma fase sai com decisão em aberto, e a pasta só é escrita depois do "ok" no resumo da árvore (`grill.md`).
3. **Toda pergunta traz recomendação**: primeira opção com "(Recomendado)", e o porquê vem da pesquisa, do spec ou do projeto, nunca "porque sim".
4. **Termina aguardando aprovação.** Escrita a pasta, pare. Nem "só a fase 1".
5. **Todo teste nasce pelo `/testar`.** O passo 1 de cada fase é a chamada dele com os cenários do contrato. Fatia nova do server vai pelo `/desenvolver-server`; refatoração prevista, pelo `/refatorar-server` ou `/refatorar-client`.

## Passo a passo

1. **Entender.** O pedido chega nos argumentos; vazio, pergunte o que planejar. Reformule em 2–3 frases (o quê, para quem: mestre, jogador, espectador; qual problema) e ache no `docs/spec.md` a seção do escopo (§3), a fase (§11) e os critérios do MVP (§13). Veio um HTML de exemplo: siga também a seção "A partir de um HTML".
2. **Pesquisar.** 2–4 `WebSearch` sobre como o mercado resolve (para um VTT: autoridade do server, reconciliação, coordenadas de mundo × tela, deduplicação de comando); `context7` para lib do projeto (as versões do repo são mais novas que o treinamento; o React Router traz os guias em `client/node_modules/react-router/docs/`). Anote fontes: entram no Contexto.
3. **Grill**, pelo `grill.md`, até o resumo da árvore receber "ok".
4. **Explorar `docs/context`.** `AGENTS.md`, o hub da área e só o sub-arquivo que o pedido precisa; confirme no código (Glob/Grep/Read) que o documentado existe. Duas listas para o README: **o que será reaproveitado** (com caminho) e **o que será criado do zero**. Área sem doc: a fase cria o hub (nome pela regra do `/atualizar-contexto`).
5. **Telas**, se houver UI: pelo `telas.md`, antes das fases. A reação do usuário à tela pode reabrir um galho do grill; reabra.
6. **Fases.** Pequenas, uma sessão cada, na ordem natural game-core → contracts → server → client. Cada uma declara `**Depende de:**` (a dependência real, nunca a ordem do texto) e `**Arquivos:**` (o que cria ou edita, specs inclusos; pasta com `/` no fim cobre tudo abaixo) e segue os 5 passos do modelo: `/testar` com os cenários → ver falhar → implementar o mínimo → ver passar, driver do `/testar` sem achado novo, `pnpm lint && pnpm typecheck` → atualizar `docs/context/`.
7. **Escrever a pasta.** `date +%Y-%m-%d`; `mkdir -p docs/plans/<data>-<slug>`; o README e os arquivos de fase a partir do `modelo/`. Nome de fase: `fase-NN-<área>-<slug>.md`, com a área do workspace (`game-core`, `contracts`, `server`, `client`, `e2e`).
8. **Conferir.** `node .claude/skills/executar-plano/driver.mjs docs/plans/<data>-<slug>` sem achado `erro`; `aviso` de `caminho-impreciso` ou `fase-sem-arquivos` se resolve dando o caminho inteiro.
9. **Encerrar.** Mostre o caminho da pasta, uma linha por fase, as decisões e o link das telas. Diga que o plano roda num chat novo com `/executar-plano docs/plans/<data>-<slug>`.

## Camadas dos cenários

Cenário vem do contrato (doc da área, spec, assinatura, `throw` e `if` da fonte), nunca de "linha não coberta"; valor esperado escrito à mão; I/O externo por fake nomeado. Cada cenário diz a camada:

- **game-core**: unit puro (VO recusa citando o valor; a mesma entrada dá o mesmo resultado).
- **contracts**: unit só para DTO com `refine`/`transform`.
- **server**: unit para BO e mapper (sem banco, sem Fastify) e service com fakes nomeados; **integração** (`server/test/integration/`, Postgres descartável, `app.inject()`, cliente Socket.IO real) para borda, DAO, permissão e **isolamento por campanha** — "campanha B não vê o dado da campanha A" é cenário obrigatório de todo dado de campanha.
- **client**: sem DOM para `src/lib/`, stores e a conta do renderer; spec de componente (Testing Library + jsdom) para `features/` e `components/`, cobrindo os cinco estados do `interface.md`.
- **e2e**: Playwright em `e2e/test/`, num grupo do `SPEC_GROUPS`; a fase de e2e vai para o fim.

## Armadilhas do formato

- **Doc não é arquivo de dono.** Em `**Arquivos:**`, todo caminho sob `docs/context/` vira trava de doc e sai da lista de dono, mesmo quando a fase cria o doc. O doc entra só no passo 5.
- **Arquivo solto da raiz some.** `eslint.config.js`, `package.json`, `vitest.config.ts` em `**Arquivos:**` são descartados pelo driver (só `AGENTS.md` e `CLAUDE.md` passam). A fase que mexe neles cita-os no passo 3 e não conta com a trava de dono.
- **Placeholder não é caminho.** `<caminho>` sobrando na fase vira `caminho-impreciso`, e a fase roda sozinha.

## A partir de um HTML

O `/construir-tela` chega aqui com um HTML de exemplo e uma descrição. **O HTML é base, nunca lei**: comunica o que a tela faz e mostra; quando diverge da boa prática ou do `interface.md`, vira pergunta do grill, com "Manter como no exemplo" entre as opções. O código nunca é transcrito: estilo inline, `onclick` e markup dão lugar às primitivas de `components/ui/` e aos tokens. O que o exemplo desenha como mapa, grid ou token vai para o renderer PixiJS (`client/src/renderer/`), não para JSX (spec §4.1).

Antes do grill, leia o HTML inteiro e tire a intenção:

- **Tipo de tela** (tabuleiro, painel lateral, tracker, listagem, formulário, biblioteca, configuração): é ele que guia a pesquisa do passo 2, com os VTTs (Foundry, Roll20, Owlbear Rodeo) como referência de tabuleiro e tracker.
- **Blocos e hierarquia**: o que é primário, o que é secundário, o que é DOM e o que é tabuleiro.
- **Ações**: para cada uma, se é comando ao server (mover token, avançar turno) ou estado local (selecionar, dar zoom).
- **Dados e quem vê o quê** (spec §3.9). Dado, endpoint ou evento que o server não tem é galho de escopo no grill: só o client contra um DTO do plano, ou fases de server.
- **Estados ausentes**: HTML estático quase nunca mostra vazio, carregando, erro, desconectado e recusado. São obrigatórios; viram telas próprias no `telas.md`.

Compare o exemplo com o mercado e com o `interface.md`: cada divergência relevante entra no grill com o que o exemplo faz, o que o mercado faz e a recomendação. No README, o cabeçalho ganha `> **Exemplo de base:** <caminho do HTML>` e as decisões vindas do exemplo levam a coluna "No exemplo".
