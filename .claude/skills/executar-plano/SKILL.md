---
name: executar-plano
description: Executa um plano do /planejamento como orquestrador — lê o plano pelo driver (fases, arquivos de dono, dependências, ondas de até 4), abre uma sessão do app por fase no mesmo checkout, passa por um portão de qualidade a cada onda (typecheck, lint, specs da onda) e, no fim, abre uma sessão com o /atualizar-contexto (esforço alto) e outra com o /commit (esforço baixo). Não implementa nada sozinho. Use quando o usuário pedir para executar, implementar, rodar ou tocar um plano de docs/plans/.
argument-hint: <docs/plans/<data>-<slug>/ ou docs/plans/<data>-<slug>.md>
allowed-tools: Read, Grep, Glob, Edit, AskUserQuestion, Bash(node:*), Bash(pnpm:*), Bash(docker:*), Bash(git status:*), Bash(git diff:*), Bash(git log:*), Bash(git branch:*), Bash(git switch:*), Bash(git rev-parse:*), Bash(ls:*), Bash(mkdir:*), Bash(rm:*)
---

# /executar-plano — Orquestrar um plano em sessões paralelas

O plano chega em `$ARGUMENTS`: a pasta `docs/plans/<data>-<slug>/` (`README.md` com o status, as decisões e o índice `## Fases`, e um `fase-NN-<área>-<slug>.md` por fase) ou o arquivo único dos planos antigos, que continua legível sem migração. A divisão é do driver `.claude/skills/executar-plano/driver.mjs` (Node puro, sem dependência): ele lê o plano e diz de que arquivos cada fase é dona, de quem ela depende, em que onda roda, que travas pega e que portas usa. O julgamento é seu: o driver dá a hipótese e o plano, a intenção. Todo caminho abaixo é relativo à **raiz do repositório**.

Você é o **orquestrador**: abre as sessões, confere o que elas entregam e decide se a próxima onda sai. Quem escreve código são as sessões das fases.

## Regras invioláveis

1. **O orquestrador não implementa.** Você não escreve código, teste nem doc de contexto. Só edita o status do plano e as notas da execução. Fase vermelha volta para a sessão dela, e não para você.
2. **Uma sessão por fase, no máximo 4 ao mesmo tempo** (o `--teto` do driver). Duas sessões da mesma onda nunca são donas do mesmo arquivo: se o driver deixar passar, pare e corrija a fixture, não o brief.
3. **Nenhuma onda sai com o portão da anterior vermelho.** Vermelho volta uma vez para a sessão dona, com a saída crua. Se ficar vermelho de novo, pare e relate (é a regra do CLAUDE.md: correção que falha duas vezes para).
4. **Nunca faça push, nem commit pelas fases.** O único commit é o da sessão do `/commit`, no fim, e ele não faz push.
5. **Achado `erro` do driver para tudo.** Um ciclo, uma dependência inexistente ou um plano sem fase: mostre o achado e pergunte. Não tente adivinhar a ordem.

## Pré-voo

1. Leia o plano inteiro (na pasta, o README e todos os arquivos de fase), o `AGENTS.md` e o hub de `docs/context/` de cada área que ele toca: é o que você vai precisar para julgar as notas.
2. `node .claude/skills/executar-plano/driver.mjs <plano>` → ondas e achados em texto; `node .claude/skills/executar-plano/driver.mjs <plano> --json --teto 4` → o mesmo em JSON, com os `specs` e as `portas` de cada fase, que o portão usa. Com achado `erro` (na pasta, também `indice-sem-arquivo` e `fase-fora-do-indice`), pare (regra 5). Com `aviso` (`fase-sem-arquivos`, `arquivo-disputado`, `indice-divergente`), siga e cite o aviso na tabela das ondas.
3. `git status --short` e `git branch --show-current`:
   - Na `main`: `git switch -c feature/<slug-do-plano>` antes de abrir qualquer sessão.
   - Com arquivos já alterados antes da execução: grave a lista em `antes.txt` na pasta da execução (`docs/plans/<slug>/.execucao/` no plano em pasta, `docs/plans/.execucao/<slug>/` no arquivo único; o brief a cita). O portão e o `/commit` vão precisar separar o que é do plano do que já estava aí.
4. `mcp__ccd_session_mgmt__list_sessions` (carregue pelo `ToolSearch`): se outra sessão ocupada edita este checkout, pergunte se é para esperar. O padrão é esperar, porque ela divide os arquivos e o Postgres.
5. Se alguma fase tem `portas`, o Docker Desktop precisa estar aberto: `docker info` responde.
6. No plano (na pasta, o status mora no `README.md`), troque `> **Status:** aguardando aprovação` por `> **Status:** em execução`. Chamar o `/executar-plano` já é a aprovação.

## Ondas

Para cada onda, na ordem do driver:

1. Gere o brief de cada fase com `node .claude/skills/executar-plano/driver.mjs <plano> --brief <N>`. Leia o brief: se a fase depende de algo que o texto do plano não diz (um nome criado por uma fase anterior que ficou diferente do que o plano previa, por exemplo), acrescente uma linha **depois** do brief, com o fato e a nota de onde ele veio.
   - Onda com fase dona de arquivo em `client/src/`: antes de abrir as sessões, grave a linha de base da lente de interface. Para cada pasta desses arquivos (a do arquivo, não `client/src` inteiro), `node .claude/skills/refatorar/driver.mjs <pasta> --so interface --min aviso` vai para `<pasta da execução>/interface-antes-onda-<N>.txt`. Pasta que ainda não existe tem linha de base vazia.
2. Abra as sessões da onda **numa única mensagem**, uma chamada de `mcp__ccd_session__start_session` por fase:
   - `initiation: "user_asked"` (o usuário pediu a execução), `context: "fresh"`, `use_worktree: false` (o mesmo checkout), `wake_when_done: true`;
   - `name: "fase-<N>"` e `title: "Fase <N> — <título>"`;
   - `prompt`: o brief inteiro, sem resumir;
   - `background`: o objetivo do plano, as decisões tomadas (a tabela do plano; na pasta, o brief já a traz) e onde esta fase entra no todo, em 3 a 6 frases;
   - sem `effort`, `model` nem `permission_mode`: a fase herda os do orquestrador.
3. Mostre a tabela da onda (fase, título, sessão linkada, arquivos de dono) e **termine o turno**. O app acorda você com um `<side-sessions-event>` quando a onda termina. Não verifique o estado por conta própria, nem com `sleep` ou `Monitor`.
4. Se a sessão parar para perguntar algo ao usuário, a resposta é dele, lá. Espere.

## Portão (a cada onda)

Ao acordar com a onda terminada:

1. Leia `<pasta da execução>/notas/fase-<N>.md` de cada fase da onda. Fase sem nota, com pendência ou com desvio que muda uma fase seguinte conta como vermelho, e o desvio vai para você decidir com o usuário.
2. `git diff --name-only` (e `git status --short` para os novos): todo arquivo mudado tem que ser de dono de uma fase da onda, estar listado como "fora da lista" numa nota ou constar em `antes.txt`. Arquivo de ninguém é vermelho.
3. Da raiz: `pnpm typecheck`, `pnpm lint` e `pnpm exec vitest run <specs da onda>` (os `specs` das fases no `--json`; os do client com `--maxWorkers=4`). Os specs de `server/test/integration/` rodam num Postgres descartável **seu**, na porta 5470 (receita do `/testar`), com o container novo a cada portão. Banco reaproveitado depois de um vermelho de `CHECK` falha a migração.
4. Onda com fase dona de arquivo em `client/src/`: rode de novo `node .claude/skills/refatorar/driver.mjs <pasta> --so interface --min aviso` em cada pasta da linha de base e compare com `interface-antes-onda-<N>.txt` pela chave `arquivo · regra · trecho` (sem o número da linha, que anda com a edição). Achado novo é vermelho da fase dona do arquivo; o que já estava na linha de base não é. Os princípios e os níveis da lente estão em `docs/context/client/interface.md`.
5. Se tudo der verde, a próxima onda sai, sem perguntar. Mostre uma linha por fase (verde, specs que rodaram).
6. Se der vermelho, carregue o `SendMessage` pelo `ToolSearch` e mande para a sessão dona (`to`: o id `local_…` do `start_session`) a saída crua e o que falta. Ela trabalha e você acorda de novo. Se o mesmo portão ficar vermelho de novo, pare: marque no plano (ou no README) `> **Status:** parado na fase <N>` e relate o que passou, o que falhou (com a saída) e o que não começou.

## Fechamento

Depois da última onda verde:

1. Rode o portão final da raiz: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm exec vitest run --maxWorkers=4` (a suíte unit inteira, com o client sob 4 workers), `pnpm test:integration` num Postgres novo e, se alguma fase tem `bench`, o `pnpm bench` (agora sem carga, para valer o número). Se der vermelho, volte à regra 3 com a fase dona do arquivo.
2. Abra a sessão do contexto e espere que ela termine: `start_session` com `name: "contexto"`, `use_worktree: false`, `wake_when_done: true`, `effort: "high"` e `prompt`: `/atualizar-contexto <resumo do que o plano entregou, com os caminhos das notas>`. O `effort` não sobe acima do seu: se você está abaixo de high, tire o campo e diga isso em uma linha.
3. Ao acordar, confira no `git diff --name-only` que ela só mexeu em `docs/context/` e no `AGENTS.md`.
4. Abra a sessão do commit: `start_session` com `name: "commit"`, `use_worktree: false`, `wake_when_done: true`, `effort: "low"` e `prompt`: `/commit <uma frase do que o plano entregou>`. Se houver `antes.txt`, acrescente: "estes arquivos já estavam alterados antes da execução e não são deste plano: não os inclua sem perguntar", com a lista.
5. Ao acordar: `git log --oneline -<n>` mostra os commits. No plano (ou no README), `> **Status:** executado`. Rode `rm -rf <pasta da execução>/travas` e `docker rm -f` nos containers `lorkarium-exec-*` e no seu.
6. Relatório final: as sessões linkadas (`[título](#local_<id>)`), os commits, o que ficou de fora e os avisos do driver que viraram realidade. Ofereça arquivar as sessões (só com o sim do usuário).

## Autoteste do driver

```bash
node .claude/skills/executar-plano/autoteste.mjs
# -> autoteste ok: 93 casos sobre 15 planos de mentira
```

Ele roda o driver sobre os planos de mentira de `fixtures/planos/` e confere cada leitura (arquivos de dono, specs, docs, migração, integração, bench, fim), cada grafo (dependência declarada e inferida, pasta como prefixo, fase sem arquivo, teto, ciclo), cada brief (seções, proibidos, travas, portas, relatório), o plano em pasta (`fixtures/planos/em-pasta/`: as mesmas ondas do arquivo único, índice sem arquivo, fase fora do índice, índice divergente, o brief que aponta para o arquivo da fase com Decisões e Telas) e a trava (dono, espera, só o dono solta). Também confere que toda opção do driver citada aqui existe no `USO`. **Regra nova entra com um plano de mentira e um caso em `casos/<assunto>.mjs`, vermelho antes da regra.** O job `quality` do CI roda o autoteste.

## Armadilhas

- **Worktree nasce da `main`, não da branch**, e precisa de um `pnpm install` próprio (GBs, caminho longo no Windows). Por isso as fases dividem o checkout e não usam `use_worktree: true`.
- **Typecheck vermelho em arquivo de outra fase** no meio da onda é a outra sessão no meio da edição. O brief manda filtrar; no portão, com a onda parada, o vermelho é real.
- **Vermelho falso por carga:** 4 sessões rodando specs mais o `pnpm dev` do usuário derrubam a suíte do client e o e2e. O portão roda com as sessões paradas; o e2e é a fase do fim, sozinha, com `--workers=1`, e as portas 5173/3333 precisam estar livres (o `pnpm dev` do usuário trava o e2e).
- **`db:generate` compara o schema inteiro:** sem a trava `migracao` cobrindo do PO ao SQL, uma migração leva o PO de outra fase.
- **Plano antigo sai serial:** os planos anteriores ao template com `**Arquivos:**` citam o nome solto (`saved-tokens.dao.ts`, `direct-messages/x.ts`). Cada fase vira `caminho-impreciso` e roda sozinha: no ensaio, os planos de tokens salvos, ciclos e amigos saíram uma fase por onda. Para ganhar paralelismo, acrescente `**Depende de:**` e `**Arquivos:**` às fases antes de executar; o driver relê.
- **Plano antigo, sem `**Depende de:**`:** o driver infere de forma conservadora (arquivo comum, mudança em contracts/game-core, fase sem arquivo). Se a onda sair serial demais, é a inferência fazendo o seu papel. Para paralelizar, declare a dependência no plano.
- **Pasta × arquivo único:** o driver decide pelo caminho (pasta com `README.md` ou `.md`). Na pasta, a **ordem** vem do índice `## Fases` do README (é ela que a inferência de dependência usa: trocar duas linhas muda as ondas), e os arquivos de dono, a dependência e o texto vêm do arquivo da fase. Quando o índice declara `Depende de` ou `Arquivos` e o arquivo diz outra coisa, vale o arquivo (`indice-divergente`): é ele que a sessão lê. O brief de pasta não copia a fase; aponta para o arquivo dela e o README.
- **O `.execucao/` mora dentro da pasta do plano** (`docs/plans/<slug>/.execucao/`), e não em `docs/plans/.execucao/<slug>/` como no arquivo único. Notas, travas e `antes.txt` seguem o `pastaDaExecucao` do brief; não monte o caminho à mão.
