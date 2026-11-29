# AGENTS.md — lorkarium

Leia este arquivo **antes** de explorar ou alterar o código. O produto está descrito em [`docs/spec.md`](docs/spec.md) (VTT de combate para RPG de mesa, independente de sistema, com servidor autoritativo). O detalhe por área do que já existe fica em [`docs/context/`](docs/context/) — abra só o arquivo relevante para a tarefa. Estilo e comportamento do agente: `CLAUDE.md`.

## Stack

| Workspace                | Tecnologias                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `client/`                | React 19, Vite 8, TypeScript, Tailwind v4 (`@tailwindcss/vite`), shadcn/ui (estilo `radix-nova`, sobre `radix-ui`, ícones `lucide-react`), React Router 8, PixiJS 8 (tabuleiro), `@lorkarium/dice-renderer` (dados 3D, carregado sob demanda), Zustand 5 (estado), Socket.IO Client 4, Zod 4, `@tauri-apps/api` 2 (só a janela da casca desktop, por `import()`), CodeMirror 6 (`@codemirror/*` + `@lezer/highlight`, editor do modelo de ficha, carregado sob demanda), `react-colorful` 5 (área de cor do seletor personalizado), `react-easy-crop` 6 (recorte da foto, capa e banner da mesa, carregado sob demanda), `@sentry/browser` 11 (relato de erro pelo túnel do server, por `import()`); dev: `@iconify-json/*` (`game-icons`, `lucide`, `tabler`, `ph`, `mdi`) e `tsx` 4, que geram os SVG dos ícones de condição |
| `server/`                | Node 26, Fastify 5, Socket.IO 4, Drizzle ORM 0.45 + `pg` (PostgreSQL 17), Pino 10, Zod 4, `@aws-sdk/client-s3` 3 (assets num S3 compatível; SeaweedFS no dev), `sharp` 0.35 (normaliza a imagem enviada e a foto do perfil), `nodemailer` 10 (SMTP; Mailpit no dev), `otpauth` 9 (TOTP do 2FA), `qrcode` 1 (QR do 2FA), `cannon-es` 0.20 (física dos dados), `fflate` 0.8 (ZIP em streaming da exportação dos dados), `@sentry/node` 11 (relato de erro, sem tracing), `tsx` (dev), `tsdown` (build → `server/dist/`), `drizzle-kit` (`server/drizzle.config.ts`, SQL em `server/drizzle/`)                                                                                                                                                                                                                                    |
| `desktop/`               | Tauri 2 + Rust (casca Windows que abre o site; plugins `updater`, `opener`, `single-instance`, `window-state`; bandeja `tray-icon`; COM do WebView2 por `webview2-com`), splash em TypeScript puro + Vite 8 (porta 1420) com `@tauri-apps/api` e Zod 4; versão por `semantic-release` 25 (commits convencionais de `desktop/`); instalador NSIS próprio (template do Tauri copiado + `nsDialogs`), arte por `playwright` + `sharp`                                                                                                                                                                                                                                                                                                                                                                                             |
| `site/`                  | Astro 7 estático (exige Node ≥ 26.13.0), Tailwind v4 (`@tailwindcss/vite`), Zod 4, `@astrojs/sitemap`; imagem `caddy:2-alpine` (ver `docs/context/site.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `packages/brand`         | Só arquivos: `tokens.css` (paleta crua), `fonts.css` (`@fontsource-variable/*`), `logo-mark.svg`, `favicon.svg`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packages/game-core`     | TypeScript puro, sem dependência: regra de jogo usada pelo server e pelo client                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `packages/dice-renderer` | three 0.186: o desenho 3D dos dados sobre a janela (o client por `import()`; a landing depois), sem React e sem nada do client                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `packages/contracts`     | DTOs em Zod 4 (o que atravessa client ↔ server por HTTP e Socket.IO)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `packages/tsconfig`      | `base.json` (strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`), `node.json`, `react.json`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Ferramentas              | pnpm 11 workspaces, TypeScript 6, ESLint 10 (flat config na raiz), Prettier 3 (+ plugin do Tailwind), Vitest 5 (`projects` na raiz), Husky + lint-staged (pre-commit), Docker Compose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## Layout do repositório

```
client/                  # Front React + Vite (dev em http://localhost:5173); alias @/* → src/*
client/src/lib/utils.ts  # O `cn` gerado pelo shadcn (aliases do components.json)
client/scripts/generate-condition-icons.ts # `pnpm icons` (predev/build): SVG brancos em client/public/condition-icons/<versão>/ (gerado, fora do git); `pnpm icons:keys`: a lista do contrato e a versão (versionadas)
client/src/code-editor/  # CodeMirror 6 (o único lugar que o importa, por `lazy`): o campo de código do editor de modelo de ficha
client/src/components/color-picker/ # Seletor de cor personalizada (popover, cores salvas); `hex-color-canvas.tsx` é o único import do `react-colorful`
client/src/components/human-check/ # Widget do Cloudflare Turnstile (cadastro e "esqueci a senha"): o único lugar que carrega o script da Cloudflare
client/src/components/image-crop/ # Diálogo de recorte por formato (foto 1:1, capa 2:1, banner 3:1); `crop-area.tsx` é o único import do `react-easy-crop`, por `lazy`
client/src/error-reports/ # `@sentry/browser` (o único lugar que o importa, por `import()`): o sink do relato de erro (ver docs/context/error-reports.md)
client/src/emotes/       # Imagens dos memes e smileys do chat (PNG 96 px, SVG dos desenhados em drawn/), `emoteImageUrlOf` e `customEmojiImageUrlOf`; catálogo em packages/contracts/src/emotes/, troca em src/lib/emote-*.ts
client/src/sheet-sandbox/ # Iframe isolado da ficha (srcdoc + CSP), SDK `window.lorkarium`, ponte do host e host da prévia
server/                  # API Fastify (PORT 3333, rotas sob /api); encanamento em src/{app,config,database}/
site/                    # @lorkarium/site: landing comercial em Astro (download do .exe); specs em site/test/, imagem em site/Dockerfile
packages/brand/          # @lorkarium/brand: paleta, fontes e logo compartilháveis (o site; a arte do instalador do desktop lê paleta e logo)
packages/game-core/      # Regra de jogo pura (coordenadas, células, distância, turnos, condições)
packages/dice-renderer/  # @lorkarium/dice-renderer: dados 3D em three.js (sem React); paleta e endereço da textura chegam por opção
packages/contracts/      # DTOs Zod compartilhados
packages/tsconfig/       # tsconfigs base
desktop/                 # @lorkarium/desktop: casca Tauri 2 (Windows); splash em src/, Rust em src-tauri/, instalador em src-tauri/nsis/, specs em test/
Dockerfile, .dockerignore # Imagem de produção (multi-estágio, node:26.13.0-bookworm-slim): migra e sobe o server, que serve o client (ver docs/context/deploy.md)
e2e/                     # @lorkarium/e2e: Playwright (playwright.config.ts sobe server + client), specs em e2e/test/
.github/                 # CI: workflows/ci.yml, actions/setup (composite), dependabot.yml; ISSUE_TEMPLATE/ (bug, sugestão), pull_request_template.md, social-preview.png (imagem do repositório)
infra/docker/smoke.sh    # Smoke da imagem (healthy, /api/health, SPA, pasta do cache gravável, ordem do log), usado pelo job docker-image do CI
infra/compose/compose.yaml # Postgres 17 (5432, usuário/senha/db lorkarium), SeaweedFS/S3 (8333, identidade em seaweedfs/s3.json) e Mailpit (SMTP 1025, caixa 8025) de desenvolvimento (pnpm db:up)
LICENSE.md, NOTICE.md     # AGPL-3.0-only na raiz (texto da gnu.org, fora do prettier); game-core e dice-renderer em MIT (LICENSE próprio); o NOTICE guarda o histórico da FSL, a marca e o conteúdo de terceiros
SECURITY.md, CONTRIBUTING.md, CODE_OF_CONDUCT.md # Comunidade do GitHub: falha em particular, PR com DCO (`git commit -s`), Contributor Covenant 2.1 pt-BR
docs/spec.md             # Planejamento e arquitetura do produto (escopo, modelo, API, eventos, segurança, fases)
docs/context/            # Memória do projeto para agentes de IA: <area>.md é o índice, <area>/ o detalhe
docs/plans/              # Planos do /planejamento, /construir-tela e /refatorar
.claude/commands/        # /commit, /planejamento, /executar-plano, /atualizar-contexto, /melhorar-skills, /construir-tela, /refatorar-server, /refatorar-client, /testar
.claude/skills/refatorar/          # /refatorar <alvo>: driver de diagnóstico estático do monorepo inteiro + refatoração em fases
.claude/skills/testar/             # /testar <alvo>: driver de auditoria dos specs + cenários do contrato → vermelho → verde → prova de que morde
.claude/skills/desenvolver-server/ # /desenvolver-server <pedido>: fatia nova do server camada por camada, com driver de conferência de camadas
.claude/skills/executar-plano/     # /executar-plano <plano>: orquestrador — driver reparte as fases em ondas de sessões paralelas no mesmo checkout (dono por arquivo, trava em trava.mjs), portão por onda, /atualizar-contexto e /commit no fim; travas e notas em docs/plans/.execucao/
```

O tabuleiro do client vive em `client/src/renderer/` (PixiJS, sem React); os dados 3D em `packages/dice-renderer/` (`@lorkarium/dice-renderer`, three.js, sem React; o client o carrega por `import()` em `client/src/features/dice/app-dice-renderer.ts`), e a física deles em `server/src/infrastructure/dice-physics/` (cannon-es). O Socket.IO do server vive em `server/src/realtime/` (ver `docs/context/server.md`, Tempo real).

Comandos da raiz (`package.json`):

- `pnpm dev` — sobe o Postgres e o SeaweedFS (`db:up`, espera os healthchecks), aplica as migrações e roda client e server em paralelo (exige o Docker Desktop aberto)
- `pnpm build` / `pnpm typecheck` — em todos os workspaces
- `pnpm test` — Vitest de todos os workspaces, sem a integração do server · `pnpm test:integration` — só `server/test/integration/` (exige Postgres; receita no `/testar`) · `pnpm test:packages` / `test:client` / `test:server` — uma camada, com cobertura (ver `docs/context/ci.md`) · `pnpm exec vitest run <spec>` — um spec · `pnpm exec vitest run --project @lorkarium/<nome>` — um workspace
- `pnpm site:dev` — a landing em http://localhost:4321 · `pnpm site:build` — `site/dist/` · `pnpm test:e2e:site` — o e2e da landing (ver `docs/context/site.md`)
- `pnpm desktop:dev` — a janela do app desktop sobre o `pnpm dev` (exige Rust) · `pnpm desktop:build` — instalador NSIS (ver `docs/context/desktop.md`)
- `pnpm bench` — os `*.bench.ts` (cena de estresse do tabuleiro, visão do game-core, física dos dados do server), fora do `pnpm test` e do CI (ver `docs/context/client/performance.md` e `docs/context/dice/fisica.md`)
- `pnpm lint` · `pnpm format` · `pnpm format:check`
- `pnpm mail:preview` — um exemplar de cada e-mail do sistema no Mailpit (ver `docs/context/mail.md`)
- `pnpm db:up` / `pnpm db:down` — Postgres e SeaweedFS (S3) de desenvolvimento · `pnpm db:generate` — SQL de migração a partir dos PO · `pnpm db:migrate` — aplica as migrações no `DATABASE_URL` · `pnpm db:recompress-images [--dry-run] [--yes]` — regrava em WebP os PNG opacos de fundo, mapa e biblioteca (uma vez depois do deploy; ver `docs/context/server/scripts.md`) · `pnpm db:remove-orphan-objects [--dry-run] [--yes]` — põe na fila de remoção os arquivos de mesa do bucket sem linha no banco (uma vez depois do deploy da fila; mesmo doc) · `pnpm db:seed-dev` — jogadores de teste Bia e Caio (senha `lorkarium-dev`; recusa em produção) · `pnpm db:seed-stress` — a "Mesa de estresse" da Bia no tamanho-alvo do bench (depois do `db:seed-dev`; recusa em produção)

## Camadas do server

O vocabulário segue o artigo [Diferença entre os patterns PO, POJO, BO, DTO e VO](https://www.devmedia.com.br/diferenca-entre-os-patterns-po-pojo-bo-dto-e-vo/28162) (DevMedia). O papel de cada arquivo está no sufixo do nome; detalhe, ordem de escrita e o que é pergunta em `.claude/skills/desenvolver-server/SKILL.md`.

| Sufixo                         | Camada                                                                                   | Onde                      |
| ------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------- |
| `*.dto.ts`                     | **DTO**: o que atravessa client ↔ server (schema Zod estrito + tipo inferido), sem regra | `packages/contracts`      |
| `*.vo.ts`                      | **VO**: valor imutável, sem identidade, comparado pelo valor (posição, célula, HP)       | `packages/game-core`      |
| `*.po.ts`                      | **PO**: a linha persistida (tabela Drizzle + `$inferSelect`/`$inferInsert`), sem regra   | `server/src/modules/<m>/` |
| `*.dao.ts`                     | **DAO**: consulta Drizzle; recebe `db`/`tx` pelo construtor; devolve PO                  | idem                      |
| `*.bo.ts`                      | **BO**: regra do caso de uso, construída a partir de PO convertido; sem I/O nem relógio  | idem                      |
| `*.mapper.ts`                  | conversões PO → BO → DTO                                                                 | idem                      |
| `*.service.ts`                 | orquestra DAO + mapper + BO + porta; persiste antes de confirmar                         | idem                      |
| `*.routes.ts` / `*.gateway.ts` | bordas HTTP (Fastify) e Socket.IO: valida o DTO, autor da sessão, delega                 | idem                      |
| `*.port.ts`                    | contrato de I/O (interface); adaptador em `server/src/infrastructure/`                   | idem                      |
| `*.plugin.ts`                  | fiação do módulo, registrada em `server/src/app/`                                        | idem                      |
| `*.error.ts`                   | erro de domínio com código e o valor recebido                                            | idem                      |

## Contexto por área (`docs/context/`)

Uma linha por **hub**; o detalhe mora no arquivo, não nesta tabela. O hub de um workspace tem o nome dele (`server.md`, `client.md`, `game-core.md`, `contracts.md`) e o de uma área, o nome da pasta dela no código (`combat.md`, `board.md`) — é assim que os drivers montam o `leia antes:`.

| Área             | O que cobre                                                                             | Arquivo                                                                |
| ---------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| contracts        | DTOs Zod compartilhados (auth, mesas, sessão, tabuleiro, erro)                          | [`docs/context/contracts.md`](docs/context/contracts.md)               |
| game-core        | Regra de jogo pura: célula, distância, barra, turno, visão, cone, luz, patrulha         | [`docs/context/game-core.md`](docs/context/game-core.md)               |
| dice-renderer    | Dados 3D em three.js: porta, adaptador, malhas, fade e o `look` injetado                | [`docs/context/dice-renderer.md`](docs/context/dice-renderer.md)       |
| server           | Encanamento: env, banco, migrações, app, tempo real, regras de desempenho               | [`docs/context/server.md`](docs/context/server.md)                     |
| auth             | Contas, @, e-mail cifrado, login em 2 etapas, sessão por cookie, papel global           | [`docs/context/auth.md`](docs/context/auth.md)                         |
| campaigns        | Mesas: criação, detalhe, config., código, papéis (dono, co-mestre, juggernaut)          | [`docs/context/campaigns.md`](docs/context/campaigns.md)               |
| board            | Tabuleiro: cenas (grids), endereço `sceneId`, versão e salas por grid, abas             | [`docs/context/board.md`](docs/context/board.md)                       |
| library          | Biblioteca: grids, imagens, pastas, visibilidade, apresentação e ativação               | [`docs/context/library.md`](docs/context/library.md)                   |
| library-maps     | Mapas da biblioteca: tabelas, regiões, link sobrevivente, Principal, DAOs               | [`docs/context/library-maps.md`](docs/context/library-maps.md)         |
| documents        | Documentos ricos: abas, conteúdo, prévia, posse, versão, imagens protegidas             | [`docs/context/documents.md`](docs/context/documents.md)               |
| tokens           | Barras e fases, controle, cone, luz, aura, formas, invisível, bloqueio, patrulha        | [`docs/context/tokens.md`](docs/context/tokens.md)                     |
| characters       | Personagem da mesa: tabelas, regra, `character:*`, ciclo de vida, token ligado          | [`docs/context/characters.md`](docs/context/characters.md)             |
| profiles         | Perfil: apelido, cor, bio, foto, banner, preferências, card de outra conta              | [`docs/context/profiles.md`](docs/context/profiles.md)                 |
| badges           | Insígnias: catálogo do admin, imagem 128, ordem, concessão por conta, card              | [`docs/context/badges.md`](docs/context/badges.md)                     |
| saved-colors     | Cores salvas por conta: tabela, teto de 24, três rotas, trava da corrida                | [`docs/context/saved-colors.md`](docs/context/saved-colors.md)         |
| saved-tokens     | Tokens salvos do membro: retrato, imagens em coluna, pastas, teto por plano, spawn      | [`docs/context/saved-tokens.md`](docs/context/saved-tokens.md)         |
| custom-emojis    | Emojis da conta: cota por plano, GIF na Lenda, inativos, rotas, cache do chat, admin    | [`docs/context/custom-emojis.md`](docs/context/custom-emojis.md)       |
| plans            | Planos: grade, dono × conta, Dono, Apoiador, `PLAN_LIMIT`, excedente só leitura, cota   | [`docs/context/plans.md`](docs/context/plans.md)                       |
| billing          | Cobrança: costura com o serviço de cobrança, plano pago, `/api/billing`, telas          | [`docs/context/billing.md`](docs/context/billing.md)                   |
| combat           | Condições (lista, cor, stacks, imagem) e combate: entradas, turno, rodada               | [`docs/context/combat.md`](docs/context/combat.md)                     |
| round-cycles     | Ciclos por rodada: fases com imagem, virada no combate, escolha, quem vê, aviso         | [`docs/context/round-cycles.md`](docs/context/round-cycles.md)         |
| drawings         | Desenhos da cena: formas, cor, dono, camada própria, lote, precondição                  | [`docs/context/drawings.md`](docs/context/drawings.md)                 |
| effect-areas     | Áreas de efeito: formas, casas pintadas, autor, alças, versão                           | [`docs/context/effect-areas.md`](docs/context/effect-areas.md)         |
| walls            | Paredes e portas: tipos, formas, passagem, porta vista, visão                           | [`docs/context/walls.md`](docs/context/walls.md)                       |
| lights           | Luzes do mapa: ponto, alcance, cor, cone, aceso/apagado, só o mestre                    | [`docs/context/lights.md`](docs/context/lights.md)                     |
| pings            | Ping no mapa: anel efêmero com o nome, alcance pela sala do grid, sem versão            | [`docs/context/pings.md`](docs/context/pings.md)                       |
| sheets           | Fichas: modelo e ficha na biblioteca, dono (jogador ou token), sandbox, SDK, console    | [`docs/context/sheets.md`](docs/context/sheets.md)                     |
| dice             | Dados: física no server, ondas, até 20 modelos, secreta, balde, salvas, bandeja         | [`docs/context/dice.md`](docs/context/dice.md)                         |
| chat             | Chat da mesa (efêmero): Mesa, sussurro, privado, grupo, falar como token, salas         | [`docs/context/chat.md`](docs/context/chat.md)                         |
| sessions         | Sessão ao vivo da mesa (Socket.IO): presença, ausência, snapshot, versão                | [`docs/context/sessions.md`](docs/context/sessions.md)                 |
| account-security | Conta: senha, sessões ativas, troca de e-mail, 2FA da conta, avisos por e-mail          | [`docs/context/account-security.md`](docs/context/account-security.md) |
| assets           | Imagens da mesa: S3, cache em disco, envio, link seguro, leitura pela origem            | [`docs/context/assets.md`](docs/context/assets.md)                     |
| mail             | E-mails do sistema: molde HTML/texto, catálogo de templates, PNGs, prévia               | [`docs/context/mail.md`](docs/context/mail.md)                         |
| user-admin       | Backoffice das contas: lista, papel, suspensão, exclusão, teste de e-mail               | [`docs/context/user-admin.md`](docs/context/user-admin.md)             |
| account-links    | Convite, cadastro público por e-mail, nova senha (admin ou "esqueci"), Turnstile        | [`docs/context/account-links.md`](docs/context/account-links.md)       |
| legal            | Termos, Privacidade e Uso no app: redirect à landing, aceite, versão, código-fonte      | [`docs/context/legal.md`](docs/context/legal.md)                       |
| client           | SPA: estrutura, rotas, shell e home, testes, design system, desempenho                  | [`docs/context/client.md`](docs/context/client.md)                     |
| ci               | Testes por camada, cobertura, build, pipeline do GitHub Actions, e2e por grupo          | [`docs/context/ci.md`](docs/context/ci.md)                             |
| desktop          | Casca Tauri 2: splash, updater, bandeja, janelas de Chat/Dados/Imagens e instalador     | [`docs/context/desktop.md`](docs/context/desktop.md)                   |
| site             | Landing comercial: Astro estático, download do .exe pela API do GitHub, legais          | [`docs/context/site.md`](docs/context/site.md)                         |
| brand            | Pacote da marca: paleta crua, fontes self-host, logo                                    | [`docs/context/brand.md`](docs/context/brand.md)                       |
| deploy           | Runbook: imagem, Coolify, AWS S3 e IAM, envs, DNS, primeiro deploy, voltar              | [`docs/context/deploy.md`](docs/context/deploy.md)                     |
| health           | `GET /api/health` (ping no Postgres, 200/503, pública)                                  | [`docs/context/health.md`](docs/context/health.md)                     |
| access-log       | Registro de acesso (Marco Civil art. 15): IP, hora e conta no S3 por 6 meses            | [`docs/context/access-log.md`](docs/context/access-log.md)             |
| housekeeping     | Limpeza de hora em hora: recibos, sessões, links vencidos, medidas, em lotes            | [`docs/context/housekeeping.md`](docs/context/housekeeping.md)         |
| friends          | Amigos: pedidos pelo @, par canônico, bloqueio mútuo, tetos, mesas do dono, presença    | [`docs/context/friends.md`](docs/context/friends.md)                   |
| direct-messages  | Mensagens privadas efêmeras entre amigos online: `dm:*`, "digitando", baldes próprios   | [`docs/context/direct-messages.md`](docs/context/direct-messages.md)   |
| reputation       | Voto 👍/👎 entre quem divide mesa: tabela, resumo com mínimo de votos, rotas            | [`docs/context/reputation.md`](docs/context/reputation.md)             |
| reports          | Denúncias: motivo, mesa em comum, prints, fila do admin, retorno, guarda de 6 meses     | [`docs/context/reports.md`](docs/context/reports.md)                   |
| feedback         | Relatos de bug e sugestões: fila do admin, rascunho, issue no GitHub pela App, e-mail   | [`docs/context/feedback.md`](docs/context/feedback.md)                 |
| error-reports    | Sentry: `log.error` é alarme, gancho no pino, túnel do navegador, trava, Teste de erros | [`docs/context/error-reports.md`](docs/context/error-reports.md)       |
| broadcasts       | Comunicados por e-mail: segmentos, prévia, teste, total digitado, fila em lotes         | [`docs/context/broadcasts.md`](docs/context/broadcasts.md)             |
| sanctions        | Medidas contra contas: aviso, remoção, suspensão, exclusão agendada, contestação        | [`docs/context/sanctions.md`](docs/context/sanctions.md)               |
| data-export      | "Baixar meus dados": ZIP em streaming, o que entra e o que não, 1 por dia, pagamentos   | [`docs/context/data-export.md`](docs/context/data-export.md)           |

Área sem linha aqui ainda não tem doc: o `/atualizar-contexto` cria o hub junto com o primeiro código da área. Até lá, a referência é o `docs/spec.md`.

## Testes

- Vitest em todo workspace, rodado da raiz. Specs em `<workspace>/test/` espelhando `src/`; integração do server em `server/test/integration/`; fábricas e fakes em `<workspace>/test/support/`.
- O que é provado onde: game-core e contracts em unit puro; no server, BO, mapper e service em unit (sem banco, sem Fastify, portas por fake nomeado) e borda, DAO, permissão e isolamento por campanha em integração (Postgres descartável, nunca o do `pnpm db:up`); no client, `src/lib/`, stores, serviços e a conta do renderer sem DOM, e `components/`/`features/` como spec de componente; no desktop, a splash em `desktop/test/` (jsdom por arquivo) e o Rust em `cargo test` (`desktop/src-tauri`, fakes nomeados atrás de `trait`). Detalhe por workspace em `.claude/commands/testar.md`.
- Cobertura por `@vitest/coverage-v8`, só relatório (sem limiar), nos scripts por camada. Spec de componente no client com Testing Library (`react`, `user-event`, `jest-dom`) sobre `jsdom` (setup em `client/test/setup.ts`). E2E com Playwright (só Chromium) em `e2e/test/`, por `pnpm test:e2e`; um grupo do CI por `--project=<grupo>`, e spec novo entra no `SPEC_GROUPS` de `e2e/playwright.config.ts` (ver `docs/context/ci/e2e.md`).

## Checklist rápido antes de editar

1. Achar o workspace e a área do pedido; ler o `docs/context/<área>.md` (ou a seção do `docs/spec.md`) antes de qualquer fonte.
2. Regra de jogo que o client também calcula → `packages/game-core`. Forma de dado que atravessa a rede → `packages/contracts`. Decisão de permissão e caso de uso → BO do módulo no server.
3. Server: a camada está no sufixo do arquivo (tabela acima); feature nova = pasta em `server/src/modules/` com plugin próprio registrado em `server/src/app/`. Conferir com `node .claude/skills/desenvolver-server/driver.mjs <alvo>`.
4. Client: tabuleiro no renderer PixiJS (`src/renderer/`, sem React); rede em `src/services/`; estado confirmado × local em `src/stores/`; tela em `src/features/<área>/`. Rota do React Router 8: ler `client/node_modules/react-router/docs/` antes.
5. Env var nova: schema Zod em `server/src/config/`, `server/.env.example`, e o valor recebido por parâmetro — nunca `process.env` fora de lá e de `src/index.ts`.
6. Mexeu no renderer, na visão/névoa/luz do client ou na regra de visão e passagem do game-core: ler as "Regras de desempenho" de `docs/context/client/performance.md` e rodar `pnpm bench` antes e depois (a memória é por identidade de array; um `map` no lugar errado desfaz tudo).
7. Antes de finalizar: `pnpm test && pnpm lint && pnpm typecheck`.
