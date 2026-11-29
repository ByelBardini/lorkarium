# CI

Qualidade e testes do monorepo: scripts de teste por camada, cobertura e (nas seções seguintes) o pipeline do GitHub Actions. Todo job do CI chama um script da raiz; o comando nunca é repetido no YAML.

> **Detalhe por assunto em [`ci/`](ci/) — abra só o arquivo da tarefa.** Este hub guarda os testes por camada, o build, o pipeline, a supply chain e o hook local.

| Assunto                                            | Arquivo                                       |
| -------------------------------------------------- | --------------------------------------------- |
| E2E: Playwright, servidores, specs de `e2e/test/`  | [`e2e.md`](ci/e2e.md)                         |
| E2E das fichas: grupos `sheets*`, Ficha de Lork    | [`e2e-fichas.md`](ci/e2e-fichas.md)           |
| O que cada spec do e2e prova                       | [`e2e-specs.md`](ci/e2e-specs.md)             |
| O que provam os specs de conta, backoffice, planos | [`e2e-specs-conta.md`](ci/e2e-specs-conta.md) |
| O que provam os specs do topo, painel e chat       | [`e2e-specs-sala.md`](ci/e2e-specs-sala.md)   |
| Armadilhas de teste, cobertura, build e e2e        | [`armadilhas.md`](ci/armadilhas.md)           |

## Testes por camada

| Script                  | Projeto(s) Vitest                                                                                | O que prova                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test:packages`    | `@lorkarium/game-core`, `@lorkarium/contracts`, `@lorkarium/dice-renderer`, `@lorkarium/desktop` | regra de jogo pura, DTO com regra própria, o renderer dos dados 3D (jsdom, sem WebGL) e a casca desktop: splash, release, guarda do NSIS (o Rust roda no job `desktop`) |
| `pnpm test:client`      | `@lorkarium/client`                                                                              | `src/lib/`, stores, serviços, conta do renderer                                                                                                                         |
| `pnpm test:server`      | `@lorkarium/server`                                                                              | BO, mapper, service, config e adaptadores (sem banco, sem Fastify)                                                                                                      |
| `pnpm test:integration` | `@lorkarium/server-integration`                                                                  | bordas, DAO, permissão e isolamento por campanha em Postgres real; o teto de consultas por comando (`query-budget.spec.ts`)                                             |
| `pnpm test`             | todos menos a integração                                                                         | atalho local, sem cobertura                                                                                                                                             |

- A integração roda em paralelo (`maxWorkers: 4`) num Postgres só, com **um banco por worker**: `server/test/support/integration-setup.ts` cria `<banco>_worker_<VITEST_POOL_ID>` e troca o `DATABASE_URL` antes de cada spec. Banco de rascunho de spec de migração precisa de nome único entre arquivos; S3 e Mailpit são divididos, então chave e destinatário são aleatórios.
- Os três primeiros rodam com `--coverage` (`@vitest/coverage-v8`), configurado em `vitest.config.ts`: reporter `text-summary` (log) + `html` (em `coverage/`). **Sem limiar mínimo**: cenário vem do contrato, não de linha descoberta (skill `testar`). A integração roda sem cobertura.
- `pnpm typecheck` checa os specs: o `include` de cada `tsconfig.json` de workspace tem `test`.
- ESLint e Prettier ignoram `.claude/worktrees/`: um checkout aninhado tem seu próprio ciclo de verificação e não deve duplicar o código nem reintroduzir fixtures e artefatos nos checks da raiz.
- Em máquina local sob carga, `pnpm test --maxWorkers=2` limita os processos sem mudar os cenários executados; o padrão pode causar timeouts de interação por disputa de CPU/memória.
- `pnpm bench` (`vitest bench --run`, os `*.bench.ts`) fica **fora** do `pnpm test` e do CI: os runners oscilam e a suíte já é instável sob carga, então um limiar de tempo daria vermelho falso. É medição local, fase a fase (ver [`client/performance.md`](client/performance.md)).

## Build

`pnpm build` roda o `build` de cada workspace: client (`tsc && vite build` → `client/dist/`) e server (`tsdown` → `server/dist/index.mjs`, `server/dist/deploy-migrate.mjs`, `server/dist/recompress-images.mjs` e `server/dist/remove-orphan-objects.mjs`, com um chunk comum, + sourcemap). Config em `server/tsdown.config.ts`:

- ESM, `platform: 'node'`, alvo `node26`, entradas `src/index.ts` e `src/deploy-migrate.ts`.
- `@lorkarium/*` vão **dentro** do bundle (`deps.alwaysBundle`): os pacotes internos exportam `.ts` cru, que o Node não carrega de `node_modules`.
- As outras dependências ficam externas (inclusive o binário nativo do `@node-rs/argon2`): o deploy precisa do `node_modules` de produção do server ao lado do `dist/`.
- O `src/database/migrate.ts` entra no bundle pelo `deploy-migrate.mjs`: em produção a migração é ele, no início do container, sem `drizzle-kit` (ver `server/scripts.md`).

## Imagem de produção (`Dockerfile`)

`Dockerfile` e `.dockerignore` na raiz (detalhe e runbook em [`deploy.md`](deploy.md)). Estágios em `node:26.13.0-bookworm-slim`: `build` (`pnpm install --frozen-lockfile` só de `.`, `@lorkarium/client...` e `@lorkarium/server...`, cache do store por `--mount=type=cache`; build do client e do server), `prod-deps` (`pnpm --filter @lorkarium/server deploy --prod --legacy /out`: o pnpm 11 pede `--legacy` sem `inject-workspace-packages`) e `runtime` (`node_modules` de produção, `server/dist`, `server/drizzle`, `client/dist`; `USER node`; `HEALTHCHECK` por `fetch`; `CMD` migra e `exec` o server). O `.dockerignore` leva só o `package.json` do `e2e/` e do `desktop/`: o lockfile cita os dois workspaces.

Node **26.13.0 LTS**, alinhado com `.nvmrc` e `engines`, inclui a correção do Brotli (CVE-2026-111497) publicada no 26.12.1. Os Dockerfiles fixam a versão completa e instalam `pnpm@11.9.0` pelo npm: Node 26 não distribui Corepack.

## Pipeline (`.github/workflows/ci.yml`)

Roda **só** em `pull_request`: a `main` é protegida (PR + `ci-ok`), então um run no `push` do merge repetiria os mesmos checks. `permissions: contents: read`; `concurrency` por ref, cancelando o run antigo do PR. Todo job começa com `actions/checkout` + o composite `./.github/actions/setup` (pnpm pelo `packageManager`, Node pelo `.nvmrc` (versão exata `26.13.0`, LTS com as correções de segurança de outubro de 2026), cache do store, `pnpm install --frozen-lockfile` com `HUSKY=0`).

| Job                | Comando                                                                                                                                                                                                                                                                                                                                          | O que barra                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| `quality`          | `lint`, `format:check`, `typecheck`, os 4 `autoteste.mjs` das skills                                                                                                                                                                                                                                                                             | estilo, formato, tipo (inclusive de spec), driver de skill quebrado                             |
| `test-packages`    | `pnpm test:packages`                                                                                                                                                                                                                                                                                                                             | regra do game-core, DTO do contracts                                                            |
| `test-client`      | matriz `shard` 1 a 3, `fail-fast: false`: `pnpm test:client --shard=<n>/3`                                                                                                                                                                                                                                                                       | lógica do client                                                                                |
| `test-server`      | `pnpm test:server`                                                                                                                                                                                                                                                                                                                               | unit do server                                                                                  |
| `test-integration` | matriz `shard` 1 e 2, `fail-fast: false`; service `postgres:17-alpine` (tmpfs) + SeaweedFS (`./.github/actions/seaweedfs`) + Mailpit (`./.github/actions/mailpit`) → `pnpm db:migrate` → `pnpm test:integration --shard=<n>/2`                                                                                                                   | borda, DAO, migração quebrada, S3, entrega SMTP                                                 |
| `build`            | `pnpm build`                                                                                                                                                                                                                                                                                                                                     | client, server ou site que não empacota (o job passa as variáveis de build do site)             |
| `docker-image`     | service `postgres:17-alpine` + SeaweedFS + Mailpit → `docker/build-push-action` (`load: true`, cache `type=gha`) → `docker run --network host` com `NODE_ENV=production` (o registro de acesso no bucket dos assets, o par de teste do Turnstile) → `bash infra/docker/smoke.sh lorkarium http://localhost:3333`                                 | Dockerfile, bundle ou migração que não sobe; SPA não servida                                    |
| `e2e`              | matriz por grupo (`table`, `tokens`, `scene`, `combat`, `vision`, `lighting`, `library`, `dice`, `friends`, `sheets`, `sheets-lork`, `player-tokens`, `account`, `backoffice`, `plans`), `fail-fast: false`: mesmo Postgres de serviço + SeaweedFS (+ Mailpit só no `account`) → `e2e:install` → `test:e2e --project=<grupo>` (15 min por grupo) | client que não abre ou não alcança o server pelo proxy                                          |
| `desktop`          | `windows-latest`; `dorny/paths-filter` pula os passos sem mudança em `desktop/**`; `Swatinem/rust-cache` → `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test` em `desktop/src-tauri`                                                                                                                                 | Rust da casca (ver [`desktop.md`](desktop.md))                                                  |
| `site`             | `vitest run --project @lorkarium/site` → imagem `site/Dockerfile` (build-args de CI com `LEGAL_DRAFTS_ALLOWED=true`, cache `type=gha,scope=site`) → `bash infra/docker/site-smoke.sh lorkarium-site http://localhost:8080` → `e2e:install` → `test:e2e:site`                                                                                     | landing que não testa, não empacota, não serve as rotas ou não baixa (ver [`site.md`](site.md)) |
| `ci-ok`            | `if: always()`, `needs` de todos; falha se algum `failure`/`cancelled`                                                                                                                                                                                                                                                                           | é o **único** check obrigatório da `main`                                                       |

O SMTP do `test-integration` é a action `.github/actions/mailpit` (`axllent/mailpit:v1.27.0`, SMTP 1025 e API 8025, espera do `/readyz`); só o `smtp-mailer.spec.ts` fala com ele, pelas `MAILPIT_SMTP_URL`/`MAILPIT_API_URL` do `env` do job. Nenhum job define `SMTP_URL`: o server cai no `LogMailer` (os specs passam um `MailerFake` ao `buildApp`), e o e2e troca o `SMTP_URL` pelo `E2E_SMTP_URL` (vazio = `LogMailer`) no `playwright.config.ts` (ver `server/mail.md`). Só o grupo `account` do `e2e` sobe a mesma action e define `E2E_SMTP_URL`/`E2E_MAILPIT_API_URL` (1025/8025): o `sign-up.spec.ts` lê os links no Mailpit e pula sem eles. O S3 dos dois jobs é a action composta `.github/actions/seaweedfs`: `docker run` do `chrislusf/seaweedfs:4.48` com dados em tmpfs, a identidade de `infra/compose/seaweedfs/s3.json` e espera do `/healthz` (até 60 s). É passo, e não `services:`, porque serviço do Actions não aceita comando e o volume do `s3.json` só existe depois do checkout. As `S3_*` ficam no `env` do job.

- `pnpm audit --prod --audit-level high` roda no `quality` com `continue-on-error`: informativo.
- O `coverage/` de cada job de teste sobe como artefato (`coverage-<camada>`, 7 dias), mesmo com teste vermelho. No client é um por shard (`coverage-client-<n>`), cada um só com os specs daquele shard.
- O `test-client` é dividido por `--shard` do Vitest, não por grupo nomeado como o e2e: inteiro, estourava os 10 min do job. O Vitest reparte os arquivos sozinho, então spec novo não precisa de lista. Reproduzir um shard: `pnpm test:client --shard=2/3`. O `test-integration` também (2 shards, cada um com Postgres, SeaweedFS e Mailpit próprios): inteiro, chegou a 9 min 15 s e foi cancelado nos 10 min; `pnpm test:integration --shard=1/2`.
- Falha no `e2e`: artefato `playwright-report-<grupo>` (relatório HTML + `test-results/` com o trace do retry; abrir com `pnpm --filter @lorkarium/e2e exec playwright show-trace <zip>`). Sem cache de navegador: o `--with-deps` instala as libs do SO de qualquer jeito.
- O e2e é dividido por **grupo nomeado** (projeto do Playwright), não por `--shard`: num worker a suíte inteira passava de 20 min e estourava o job. Os grupos ficam no `SPEC_GROUPS` de `e2e/playwright.config.ts`, balanceados pelo `test.setTimeout` dos specs. O config **recusa** spec fora de grupo, listado sem arquivo ou repetido (senão ele rodaria local e nunca no CI). Grupo novo entra também no `matrix.group` do `ci.yml`.
- **Job novo entra no `needs` do `ci-ok`**; senão ele roda mas não protege a `main`. Job pulado por `if:` conta como sucesso para o `ci-ok`.
- Action sempre fixada por SHA completo com `# vX.Y.Z` ao lado (o Dependabot atualiza os dois).
- **Release do desktop** fica fora do `ci.yml`: `.github/workflows/desktop-release.yml`, disparado por push na `main` em `desktop/**` (versão semântica pelo semantic-release a partir dos commits convencionais que tocaram `desktop/`, tag `desktop-v<versão>`, rascunho publicado depois do upload do instalador) (ver [`desktop.md`](desktop.md), Lançar uma versão).
- Validar antes do push: `MSYS_NO_PATHCONV=1 docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:1.7.12 -no-color`.

Reproduzir um job localmente: o mesmo script da raiz. Para `test-integration`, o Postgres (5434), o SeaweedFS (8334) e o Mailpit (1026/8026) descartáveis da receita do `/testar` + `DATABASE_URL`, as `S3_*` e `NODE_ENV=test`, depois `pnpm db:migrate && pnpm test:integration`.

## Supply chain

- Actions fixadas por SHA completo (tag pode ser movida para código malicioso); o comentário `# vX.Y.Z` diz a versão.
- Comunidade (fora do CI, mas em `.github/`): `ISSUE_TEMPLATE/bug.yml` e `sugestao.yml` (formulários; `config.yml` desliga a issue em branco e manda falha de segurança ao _Report a vulnerability_ e suporte ao site), `pull_request_template.md` (o que muda, como testar, checklist `test/lint/typecheck`, docs e DCO) e `social-preview.png` (ver [`site/capturas.md`](site/capturas.md)). O `pnpm format:check` cobre o YAML e o Markdown deles.
- `.github/dependabot.yml`: `npm` (diretório `/`, semanal, grupos `dev-dependencies` e `production-dependencies` só para minor/patch; major vem em PR próprio) `github-actions` (semanal, um grupo, atualiza SHA e comentário juntos) e `cargo` (`/desktop/src-tauri`, semanal, um grupo minor/patch). Os três com `cooldown.default-days: 7`, a quarentena para a comunidade detectar release comprometida.
- `pnpm audit` é informativo (ver Pipeline).
- Proteção da `main` (configurada no GitHub, fora do repo): exigir PR e o check `ci-ok`. Só ele é obrigatório: um filtro por pasta (`paths:`) deixaria check obrigatório pendente para sempre, e o `ci-ok` permite ligar `dorny/paths-filter` depois sem travar PR.

## Hook local

`pnpm install` roda o `prepare` (`husky`), que aponta o `core.hooksPath` para `.husky/_`. O `.husky/pre-commit` chama o `lint-staged` (config no `package.json` da raiz), só nos arquivos _staged_:

- `*.{ts,tsx,js,mjs}` → `eslint --fix --no-warn-ignored` e `prettier --write`;
- `*.{json,md,css,yml,yaml}` → `prettier --write`.

Formato e erro corrigível são consertados dentro do commit; erro de ESLint sem correção automática (`any`, variável não usada) **barra** o commit. Os ignores do ESLint e do Prettier valem (`docs/pages/`, fixtures das skills; o ESLint pula também `docs/plans`, com as telas `.mockup.tsx` de rascunho). Teste e typecheck ficam no CI. Emergência: `git commit --no-verify` — o `quality` do CI barra do mesmo jeito.
