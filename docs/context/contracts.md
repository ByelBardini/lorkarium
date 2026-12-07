# Contracts

DTOs em Zod 4 do que atravessa client ↔ server (corpo HTTP, resposta, payload Socket.IO). Vive em `packages/contracts/src/`, exportado por `@lorkarium/contracts` (`src/index.ts` reexporta tudo). Única dependência: `zod`.

## Estrutura

- `src/auth/` — login e usuário autenticado
- `src/profiles/` — card de perfil de outra conta, voto de reputação e denúncia; [contratos](contracts/conta.md#card-de-perfil-srcprofiles)
- `src/screenshots/` — o print da denúncia e do relato: `SCREENSHOTS_MAX` (5), `SCREENSHOT_MAX_BYTES` (5 MiB), `SCREENSHOT_MIME_TYPES`, `screenshotIdsDto` (sem id repetido), `screenshotDto`, `screenshotResponseDto`; os `USER_REPORT_ATTACHMENT*` da denúncia apontam para eles
- `src/error-reports/` — `errorReportingSettingsDto` (`{ dsn, environment, release }`, `dsn` nulo sem Sentry) e as partes do envelope do Sentry que o túnel lê (`errorReportEnvelopeHeaderDto`, `errorReportItemHeaderDto`, `errorReportEventDto`, todos `looseObject`: só os campos que a regra toca); [`error-reports.md`](error-reports.md)
- `src/feedback/` — relatos de bug e sugestões (`feedbackRequestDto` com o `content` por `kind`, a fila, o rascunho, publicar e a resposta com o link `https://github.com/…`); [`feedback.md`](feedback.md)
- `src/account/` — perfil (@, apelido, cor, bio, preferências de jogo, banner), foto, senha, e-mail, sessões, 2FA e cores salvas
- `src/badges/` — insígnias do backoffice (catálogo, ordem, concessão, imagem 1:1); [contratos](contracts/insignias.md)
- `src/color/` — `hex-color.dto.ts`: `hexColorDto` (`#rrggbb` opaco e minúsculo, tipo `` `#${string}` ``), `paletteOrHexDto(paleta)` e `isHexColor`. Cor personalizada só entra por aqui: a regex é o que impede injeção em `style` inline e SVG
- `src/http/` — formas transversais da API HTTP (erro)
- `src/campaigns/` — mesa (campanha): resumo, detalhe, criação e entrada por código
- `src/sessions/` — sessão ao vivo da mesa (Socket.IO): comandos, eventos e acks
- `src/assets/` — imagem enviada à mesa (arquivo ou link) e a leitura dela
- `src/library/` — biblioteca de grids: grids e pastas da mesa por REST, `library:changed`
- `src/documents/` — documentos da biblioteca: conteúdo rico fechado, comandos versionados, resumos, a prévia da biblioteca (`document-preview.dto.ts`) e imagens; [contratos](documents/contratos.md).
- `src/dice/` — rolagem de dados (Socket.IO): comando, ack e eventos com o trajeto 3D; rolagens salvas (REST)
- `src/emotes/` — catálogo de memes e smileys (dados puros: ids, códigos, categoria, emoji do teclado), usado pelo client e pelo server: [`client/chat-emotes.md`](client/chat-emotes.md)
- `src/custom-emojis/` — emojis da conta: `customEmojiNameDto` (padrão + fora do catálogo), lista, renomear, params (o do admin também), `customEmojiRefsDto` dos eventos, `CUSTOM_EMOJI_*` (2 MiB, 128 px, 20 por mensagem, códigos de erro): [`custom-emojis.md`](custom-emojis.md)
- `src/chat/` — chat da mesa (Socket.IO): `chat:send`, ack e `chat:sent`, sem versão
- `src/plans/` — planos da conta: `USER_PLANS`, recursos do `PLAN_LIMIT`, a grade `PLAN_LIMITS` e `planLimitsDto`; [contratos](contracts/planos.md), com os DTOs que levam `planLocked` (o item só leitura pelo plano)
- `src/plans/paid-plan.dto.ts` — `higherPlanOf(plan, paidPlan)` (o maior na ordem de `USER_PLANS`, server e client), `paidPlanFields` e `checkPaidPlanPair` (o pago e a data vêm juntos)
- `src/broadcasts/` — comunicados do backoffice por e-mail (segmento, texto, prévia, rascunho, teste, confirmação com o total digitado); [`broadcasts.md`](broadcasts.md)
- `src/billing/` — rotas `/api/billing/*` do serviço de cobrança: catálogo, checkout, status, cancelamento, reembolso; [contratos](contracts/cobranca.md)
- `src/sheets/` — fichas personalizadas: modelo (código do mestre), ficha na biblioteca (nome, pasta, dono opcional: token ou jogador), valores com orçamento, `sheet:changed`, `sheet:adjustBar` e a ponte frame ↔ host; [contratos](sheets/contratos.md). `src/utf8-length.ts` conta bytes UTF-8 sem `TextEncoder`
- `src/friends/` e `src/direct-messages/` — amigos, pedidos, bloqueio (HTTP), presença da conta e mensagens diretas efêmeras (Socket.IO), tetos `FRIENDS_MAX`/`BLOCKS_MAX`/`OUTGOING_REQUESTS_MAX`/`DIRECT_MESSAGE_MAX_LENGTH` e o `typedUsernameDto` (tira o "@"); [contratos](contracts/amigos.md)
- `test/<área>/` — specs só de DTO com regra própria (`transform`, `pipe`, `refine`)

## DTOs

- `loginRequestDto` (`auth/login.dto.ts`) — corpo de `POST /api/auth/login`: `{ identifier, password, rememberMe }` (estrito: o antigo `email` é recusado). `identifier` = `loginIdentifierDto`: `trim` + minúsculas, depois e-mail (`z.email()`) **ou** o @ pelo `usernameDto`, com o "@" da frente tirado (`@Bia` → `bia`); na saída, "@" só sobra dentro de e-mail — é por ele que o server escolhe a busca. Idempotente (o client manda o que parseou). Senha de 1 a `PASSWORD_MAX_LENGTH` (256); `rememberMe` padrão `false`. Tipos: `LoginRequestDto` (saída) e `LoginRequestInput` (entrada, `rememberMe` opcional).
- `userRoleDto` / `UserRoleDto` (`auth/auth-user.dto.ts`) — papel **global** da conta: `'user' | 'admin'`. Mestre/jogador/espectador não são papel de conta (são por campanha).
- `authUserDto` / `AuthUserDto` — `{ id (uuid), username (o @), name (o apelido), email, role, color (`memberColorDto`, a efetiva), avatarId (uuid | null), plan (o do admin), paidPlan e paidPlanUntil (o pago em vigor e até quando, com a carência; os dois `null`sem pago,`checkPaidPlanPair`), lorkariumOwner (o Dono do Lorkarium, `OWNER_USERNAME`), limits (`planLimitsDto`, efetivos), customization }`; nunca leva hash de senha. `accountPlanDto` em [`contracts/planos.md`](contracts/planos.md).
- `loginResponseDto` (`login.dto.ts`) — união discriminada por `status`, estrita: `{ status: 'signed-in', user }` | `{ status: 'two-factor-required' }` (sem `user`: a sessão só nasce depois do código). Responde também `POST /api/auth/login/two-factor`.
- `twoFactorLoginRequestDto` — corpo da 2ª etapa: exatamente um entre `{ code }` (`totpCodeDto`) e `{ recoveryCode }` (`recoveryCodeDto`); os dois juntos ou nenhum são recusados.
- `meResponseDto` — `{ user: AuthUserDto | null }` (`null` = visitante anônimo).
- `apiErrorDto` / `ApiErrorDto` (`http/api-error.dto.ts`) — corpo de todo erro da API: `{ code, message, retryAfterSeconds?, invitationId? (ALREADY_INVITED), blockingCampaigns? (OWNS_SHARED_CAMPAIGNS), usedByDice? (SYMBOL_IN_USE: nomes dos dados), planLimit? (PLAN_LIMIT, ver [planos](contracts/planos.md)) }`.
- `healthResponseDto` / `HealthResponseDto` (`http/health.dto.ts`) — corpo do 200 de `GET /api/health`: `{ status: 'ok' }`.

### Mesas (`campaigns/`)

- `campaignRoleDto` (`'master' | 'player' | 'spectator'`, papel **por mesa**; o espectador só assiste — ver `docs/context/campaigns/papeis.md`), `campaignVisibilityDto` (`'public' | 'private'`), `campaignStatusDto` (`building` · `recruiting` · `ongoing` · `finished`; rótulo pt-BR e cor no client) e `contentWarningDto` (`adult` · `violence` · `horror` · `gore` · `strong-language` · `sensitive-themes`) com `contentWarningsDto` (sem repetir, na ordem) em `campaign.dto.ts`.
- `campaign-cover.dto.ts` — `campaignCoverDto`, união por `kind`: `{ kind: 'drawn', drawing: 0..2, tone: 1..4 | #rrggbb }` (`drawnCampaignCoverDto`; `campaignCoverToneDto` é o tom) | `{ kind: 'image', assetId }`. Os limites repetem `COVER_DRAWINGS`/`COVER_TONES` do game-core, onde mora `defaultCoverOf(id)` (a capa de quem nunca escolheu).
- `campaign-tags.dto.ts` — `CAMPAIGN_TAGS_MAX` (8), `CAMPAIGN_TAG_MAX_LENGTH` (24), `campaignTagKey(tag)` (sem acento, caixa nem espaço nas pontas: a identidade da tag, também usada pelo client), `uniqueCampaignTags` e `campaignTagsDto` (apara, tira repetidas mantendo a 1ª grafia, **depois** limita a 8).
- `campaignInfoDto` — a mesa sem o que depende de quem lê: `{ id, name, system | null, status, description | null, visibility, ownerId, masterName, memberCount, cover, photoAssetId, bannerAssetId, campaignArt, contentWarnings, tags, playersCreateTokens, playersDeleteTokens, limits (`planLimitsDto`, os efetivos do dono) }` (`ownerId` é o criador, o dono fixo, e `masterName` é o dele; `photoAssetId`/`bannerAssetId` são a Foto 1:1 e o Banner 3:1, `uuid | null`, sempre presentes na resposta; `null` = a tela cai na `cover`, e quem resolve é o client; `campaignArt` é o do plano do dono (falso = Capa e Banner saem da Foto; o card do Explorar, sem `limits`, também o leva); payload do `session:campaignUpdated`; as duas chaves abrem criar/editar e excluir os próprios tokens aos jogadores, regra no `token-rights` do game-core).
- `member-role.dto.ts`: `campaignMemberParamsDto { campaignId, userId }` e `updateMemberRoleRequestDto { role: 'master' | 'player' | 'spectator' }` (estritos; `master` só com poder de dono, regra no `assignableRolesOf` do game-core), de `PATCH /api/campaigns/:campaignId/members/:userId` (só mestre; a resposta é o `campaignMemberDto` puro, sem envelope; ver [`campaigns/papeis.md`](campaigns/papeis.md)).
- `campaignSummaryDto` — linha da lista: `campaignInfoDto` + `myRole` + `juggernaut` (quem lê é admin no modo juggernaut ali; então `myRole` é `master`) + `lastEnteredAt (ISO | null)`.
- `juggernaut.dto.ts`: `endJuggernautResponseDto { myRole: campaignRoleDto | null }`, resposta do `DELETE /api/campaigns/:campaignId/juggernaut` (`null` = não era membro e saiu da mesa); o `POST` responde o `campaignResponseDto`.
- `campaignDetailDto` — resumo + `members: { userId, name, role, color, avatarId | null, plan (gravado), admin, lorkariumOwner, online }[]` (`campaignMemberDto`) + `joinCode | null` (só o mestre recebe) + `hasPassword` + `createdAt` + `lastAccessAt` (a maior entrada de qualquer membro, `null` = ninguém entrou ainda; o client mostra "Último acesso"). Nunca leva senha nem hash.
- `listCampaignsResponseDto` `{ campaigns }`, `campaignResponseDto` `{ campaign: detalhe }` (também do `PATCH` e do `POST …/join-code`), `campaignIdParamsDto` `{ campaignId: uuid }`.
- `createCampaignRequestDto` (`create-campaign.dto.ts`) — corpo de `POST /api/campaigns`: `name` aparado, 1 a `CAMPAIGN_NAME_MAX_LENGTH` (80) (`campaignNameDto`); `system` até `CAMPAIGN_LABEL_MAX_LENGTH` (40) e `description` até `CAMPAIGN_DESCRIPTION_MAX_LENGTH` (500), aparados, vazio/só espaço/ausente → `null` (`optionalCampaignText`); `status` padrão `building`; `visibility` opcional (ausente = o server escolhe: privada com `privateCampaign` no plano de quem cria, senão pública); `cover` opcional, **só `drawn`** (a imagem exige a mesa criada); `password` opcional de `CAMPAIGN_PASSWORD_MIN_LENGTH` (4) a `CAMPAIGN_PASSWORD_MAX_LENGTH` (128) (`campaignPasswordDto`), `''` vale como ausente. Tipos `CreateCampaignRequestDto` (saída) e `CreateCampaignRequestInput` (entrada).
- `updateCampaignRequestDto` (`update-campaign.dto.ts`) — corpo de `PATCH /api/campaigns/:campaignId` (só mestre): `name`, `system`, `status`, `description`, `visibility`, `contentWarnings`, `tags`, `cover`, `photoAssetId`, `bannerAssetId`, `playersCreateTokens`, `playersDeleteTokens` (booleanos; `false` conta como campo) todos opcionais (`system`/`description`: ausente mantém, `null` ou só espaço limpa); `password`: ausente mantém, `null` tira, texto (4..128) troca; `photoAssetId`/`bannerAssetId` (uuid): ausente mantém, `null` tira (cada um vale sozinho como corpo). Corpo vazio é recusado; estrito.
- `join-campaign.dto.ts` — `CAMPAIGN_CODE_ALPHABET` (`23456789ABCDEFGHJKLMNPQRSTUVWXYZ`, sem 0/O/1/I) e `CAMPAIGN_CODE_LENGTH` (8); `campaignCodeDto` tira espaços e hífens e põe em caixa alta antes de validar (`' vhrn-7k2q '` → `'VHRN7K2Q'`); `joinCampaignRequestDto` `{ code, password? }` (senha de 1 a 128: a regra de tamanho mínimo é da criação); `joinCampaignResponseDto` `{ campaign: resumo }`.
- `public-campaign.dto.ts` — "Explorar mesas": `publicCampaignDto` (o `campaignInfoDto` sem `limits` + `myRole` nulo = não é membro + `hasPassword` + `masterUsername` (o @ que a busca casa inteiro) + `masterOnline` + `playersOnline` inteiro ≥ 0), `listPublicCampaignsResponseDto` `{ campaigns }` e `joinPublicCampaignRequestDto` `{ password? }` (entrar sem código; a resposta é o `joinCampaignResponseDto`).

### Assets (`assets/`)

`asset.dto.ts` — a imagem da mesa: tipos e tamanho, as finalidades com `ASSET_MAX_SIDE`, as três imagens da mesa com `ASSET_FRAME` (Foto 1:1, Capa 2:1, Banner 3:1), o retângulo do recorte em percentual no `uploadAssetQueryDto`, o link e o contorno: [contracts/assets.md](contracts/assets.md).

### Sessão ao vivo (`sessions/`)

`session.dto.ts` — a mesa é a sessão (detalhe em [`sessions.md`](sessions.md)).

- `realtime-limits.ts` — `REALTIME_MESSAGE_MAX_BYTES` (5 MiB: o `maxHttpBufferSize` do server, medido pelo maior comando válido, o `drawing:createMany` de 64 traços de 2000 pontos em precisão total, ≈ 4,8 MB — `test/realtime-limits.spec.ts`; o padrão de 1 MB do Socket.IO derrubava a conexão) e `REALTIME_COMPRESSION_THRESHOLD_BYTES` (4096: daí para cima a mensagem vai comprimida).
- `REALTIME_PATH` = `'/api/socket.io'` (o `path` do Socket.IO nas duas pontas) e `SESSION_EVENTS` (`session:join`, `session:leave`, `session:memberJoined`, `session:memberLeft`, `session:setActivity`, `session:memberActivity`, `session:memberUpdated`, `session:campaignUpdated`, `session:campaignDeleted`, `session:removedFromTable`). `sessionRemovedFromTableDto` `{ campaignId, at }`: só às conexões de quem saiu da mesa sem ela ser excluída (juggernaut que não era membro desligou o modo); sem versão, como o `campaignDeleted`.
- `sessionCommandDto` — payload de `session:join` e `session:leave`: `{ actionId (uuid), campaignId (uuid) }`, estrito (um `userId` ou `role` forjado é recusado: a identidade vem da conexão, §7.3).
- `sessionMemberDto` `{ userId, name (apelido), username, color (efetiva), avatarId | null, bannerId | null (o banner 3:1, só com personalização), bio | null, role (campaignRoleDto), juggernaut (admin no modo; listado só online), plan (gravado), admin (papel global), lorkariumOwner (o Dono do Lorkarium), online, awaySince (ISO | null: desde quando todas as abas dele estão paradas) }`.
- `sessionStateDto` `{ campaignId, version (inteiro ≥ 0), members, at (ISO) }` — o `session:state` do §7.2 **não** é um evento: chega como ack do `session:join`.
- `sessionMemberJoinedDto` `{ campaignId, version, member (com online: true e awaySince: null), at }` e `sessionMemberLeftDto` `{ campaignId, version, userId, at }`.
- `sessionJoinAckDto` (`{ ok: true, state }` | `{ ok: false, error: ApiErrorDto }`) e `sessionLeaveAckDto` (`{ ok: true }` | a mesma falha), uniões discriminadas por `ok`.
- `sessionMemberUpdatedDto` `{ campaignId, version, member (o `sessionMemberDto` inteiro, relido), at }` — `session:memberUpdated`, quando a pessoa salva apelido, cor, bio, foto ou banner, ou o backoffice troca o plano ou o papel global.
- `sessionCampaignUpdatedDto` `{ campaignId, version, campaign (campaignInfoDto), at }` — o mestre salvou as configurações ou gerou outro código, ou o backoffice trocou o plano do dono; `sessionCampaignDeletedDto` `{ campaignId, at }` — a mesa foi excluída (sem versão: a sala acaba).
- Ausência: `sessionActivityCommandDto` `{ actionId, campaignId, away }` (`session:setActivity`, estrito: `userId` forjado é recusado), `sessionActivityAckDto` (= o do `leave`: `{ ok: true }` | falha) e o evento `sessionMemberActivityDto` `{ campaignId, version, userId, awaySince (ISO | null), at }` (`session:memberActivity`).
- `MAX_OPEN_TABLES` = `5` — mesas abertas ao mesmo tempo por conexão: o server recusa a 6ª (`TOO_MANY_TABLES`) e o client avisa antes de pedir.
- `SessionClientEvents` / `SessionServerEvents` — mapas de tipo para os genéricos do Socket.IO no server e no client.

### Biblioteca (`library/`)

Imagem, agregado e apresentação versionada: [contracts/biblioteca.md](contracts/biblioteca.md). Mapas (geometria normalizada, regiões, link projetado por leitor, limites, `library:mapChanged` e `library:mapRegionShown`): [contracts/mapas.md](contracts/mapas.md).

`library.dto.ts` — os grids e as pastas da mesa por REST (detalhe e rotas em [`library.md`](library.md)).

- Limites e textos: `SCENE_NAME_MAX_LENGTH` (60), `SCENE_FOLDER_NAME_MAX_LENGTH` (40), `SCENE_FOLDER_DEPTH_MAX` (5), `UNNAMED_SCENE_NAME` (`'Grid sem nome'`), `SCENE_COPY_SUFFIX` (`' (cópia)'`).
- `sceneVisibilityDto` (`private` | `public`), `sceneFolderDto` `{ id, name, parentId | null, visibility }`, `librarySceneDto` `{ id, name, folderId | null, visibility, widthCells, heightCells, background | null, tokenCount (null para o jogador), planLocked, updatedAt (ISO) }` e `libraryDto` `{ activeSceneId | null, folders, scenes }` (resposta do `GET …/scenes`).
- Corpos: `createLibrarySceneRequestDto` `{ name?, folderId? }`, `updateLibrarySceneRequestDto` `{ name?, folderId? (null = raiz), visibility? }` (ao menos uma chave), `createSceneFolderRequestDto` `{ name, parentId?, visibility? }` e `updateSceneFolderRequestDto` `{ name?, parentId? (null = raiz) }` (ao menos uma chave). Nomes aparados, de 1 ao limite; estritos (um `campaignId` no corpo é recusado: a mesa vem da URL).
- Params: `librarySceneParamsDto` `{ campaignId, sceneId }` e `sceneFolderParamsDto` `{ campaignId, folderId }` (a borda usa o `shape` de cada campo).
- Evento `libraryChangedDto` `{ campaignId, at }` (`library:changed`, sem dado de grid) e o mapa `LibraryServerEvents`, que entra no `TableServerEvents` (junta `LibraryMapServerEvents` e `DocumentServerEvents`).
- Evento `documentTabChangedDto` `{ campaignId, documentId, tabId, version, at }` (`document:tabChanged`, nome em `DOCUMENT_EVENTS.tabChanged`; `version` é a da aba, `documentVersionDto`), em `documents/document-tab.dto.ts`: o corpo de uma aba foi salvo; só ids, sem corpo nem título. Tipo `DocumentServerEvents`. Ver [`documents.md`](documents.md) (Tempo real).
- Ativação e expulsão: `sceneActivatedDto` `{ campaignId, sceneId, previousSceneId | null, at }` (`scene:activated`, à mesa), `sceneClosedReasonDto` (`private` | `deleted`) e `sceneClosedDto` `{ campaignId, sceneId, reason, at }` (`scene:closed`, a cada socket tirado do grid); os dois entram no `LibraryServerEvents`.

### Conta (`account/`)

`usernameDto`, `memberColorDto`, perfil, foto, textura do dado (`diceNumberColorDto`), senha, e-mail, sessões ativas, 2FA e cores salvas: detalhe em [`contracts/conta.md`](contracts/conta.md). `data-export.dto.ts` — `dataExportDto` (o `dados.json`, estrito), `DATA_EXPORT_INTERVAL_HOURS`, `DATA_EXPORT_TOO_SOON_CODE`: [`data-export.md`](data-export.md).

### Backoffice (`admin/`) e links de conta (`account-links/`)

Contas do backoffice (`adminUserDto`, lista, papel, plano, exclusão), convites e nova senha, links de conta, amostras de e-mail e medidas contra contas (`account-sanction.dto.ts`): [`contracts/backoffice.md`](contracts/backoffice.md).

### Textos legais (`legal/`)

- `legal-documents.dto.ts` — `LEGAL_DOCUMENTS_VERSION` (`'2026-11-20'`: a versão dos três textos — Termos de uso, Política de privacidade e Política de uso aceitável — que o aceite grava; muda junto com o `updatedAt` da landing) e `legalDocumentDto` (`terms` | `privacy` | `acceptable-use`, tipo `LegalDocument`: os caminhos `GET /api/legal/<documento>`). Ver [`legal.md`](legal.md).

### Tempo real comum (`http/realtime-ack.dto.ts`)

- `stateVersionDto` (inteiro ≥ 0) e `realtimeAckFailureDto` (`{ ok: false, error: ApiErrorDto }`): a versão e a falha de ack que sessão e tabuleiro compartilham.

### Tabuleiro (`board/`)

**Posição e movimento livre.** `cellIndexDto` (`half-cell.dto.ts`) é a posição do token, em múltiplos de 1/64 de casa ≥ 0, recusada citando o valor e o passo ("cell 0.01 is invalid; expected a multiple of 1/64 from 0 to …"); o passo repete o `POSITION_STEP` do game-core. Vale em todo grid: o modo só muda o gesto do client. Lado do token (`tokenSideLengthDto`, `width`/`height` da caixa e da forma) e centro do `token:addPlayers` seguem em meia casa (`halfCellDto`). `sceneDto.freeMovement` é obrigatório; no `configureSceneCommandDto` é opcional (ausente mantém). A origem da `emanation` aceita centésimos, para o token fora da casa. Detalhe em [`contracts/tabuleiro.md`](contracts/tabuleiro.md).

**Token que bloqueia a visão** (`board/token.dto.ts`): `tokenDto.blocksSight` (booleano, obrigatório na saída, igual a todo público), `createTokenCommandDto`/`newTokenDto`/`updateTokenCommandDto` com `blocksSight` opcional (no `update`, ausente mantém; no `create`, ausente nasce falso), `TOKEN_SIGHT_BLOCKERS_PER_SCENE_MAX` (50) e `TOKEN_BLOCKER_LIMIT_CODE` (`'TOKEN_BLOCKER_LIMIT'`). Regra em [`tokens/bloqueio-de-visao.md`](tokens/bloqueio-de-visao.md).

Fluxo em [`board.md`](board.md). Detalhe dos DTOs do tabuleiro:

| Assunto                                                                          | Arquivo                                          |
| -------------------------------------------------------------------------------- | ------------------------------------------------ |
| cena, token, direção e cone, aparência, grupo, combate, eventos, snapshot, névoa | [`tabuleiro.md`](contracts/tabuleiro.md)         |
| desenho, área de efeito, parede, luz do mapa                                     | [`cena.md`](contracts/cena.md)                   |
| condições (definição, ativa, cor, stacks, imagem, comandos)                      | [`condicoes.md`](contracts/condicoes.md)         |
| aura (`tokenAuraDto`, os 8 efeitos, estilo)                                      | [`aura.md`](contracts/aura.md)                   |
| formas (`tokenFormDto`, `token:setForm`, `token:formChanged`, `half-cell`)       | [`formas.md`](contracts/formas.md)               |
| enquadramento da borda redonda (`tokenFramingDto`, onde o `framing` viaja)       | [`enquadramento.md`](contracts/enquadramento.md) |
| patrulha (`token:setPatrol*`, `token:patrolsChanged`, `patrolPauses`)            | [`patrulha.md`](contracts/patrulha.md)           |
| ping efêmero (`board:ping` / `board:pinged`)                                     | [`ping.md`](contracts/ping.md)                   |
| tokens salvos (`savedTokenBodyDto`, requisições, pastas)                         | [`saved-tokens.md`](saved-tokens.md)             |

Ciclos por rodada (comandos `cycle:*`, `cycle:listChanged` cortado por membro, `cycle:announced`, tetos): [`contracts/ciclos.md`](contracts/ciclos.md).

### Dados (`dice/`)

`dice.dto.ts` — comando `dice:roll`, ack com `rollId` e o resultado (só a quem rolou), eventos `dice:rolled` (resultado, aparência e trajeto 3D) e `dice:rolledSecretly` (aviso sem valor), `DiceClientEvents`/`DiceServerEvents` no `TableClientEvents`/`TableServerEvents`; `saved-roll.dto.ts` — corpos, params e respostas das rolagens salvas (REST): detalhe em [`contracts/dados.md`](contracts/dados.md).

### Chat (`chat/`)

`chat.dto.ts` — canal (Mesa/sussurro, privado, grupo), quem fala (si ou token), `chat:send` com ack `messageId` e `chat:sent` sem versão; `ChatClientEvents`/`ChatServerEvents` no `TableClientEvents`/`TableServerEvents`: detalhe em [`contracts/chat.md`](contracts/chat.md).

### Fichas (`sheets/`)

`sheet-template.dto.ts` (modelo: resumo sem código, `files` e manifesto), `sheet-template-files.dto.ts` (lista de arquivos: caminhos, `index.html`, 512 KiB somados, 64 arquivos), `sheet-template-asset.dto.ts` (fontes e imagens do modelo, `assets` do manifesto e do `.lksheet`; ver [`sheets/arquivos.md`](sheets/arquivos.md)), `sheet.dto.ts` (ficha e resumo da biblioteca, dono `holder`, lista por token, visibilidade `controllers`/`table`, comandos com `actionId`, recibo, `sheet:changed` sem valores, `sheet:adjustBar` com o `barChangeDto`, criar barra no dono pela `POST …/bars`), `sheet-values.dto.ts` (valores JSON com travessia iterativa: 256 KiB, profundidade 8, 1000 chaves, chave de até 64), `sheet-bridge.dto.ts` (mensagens do `MessagePort`, inclusive a bandeja da sala `dice.tray.*` e `dice.saved.list` com os resultados `sheetFrameTrayRollDto` e `sheetFrameSavedRollsDto`) e `sheet-bridge-documents.dto.ts` (o que o host responde às leituras de documentos; ver [`sheets/documentos.md`](sheets/documentos.md)): detalhe em [`sheets/contratos.md`](sheets/contratos.md).

## Regras de arquitetura

- Todo objeto é `z.strictObject`: campo extra é recusado (um `role` ou `userId` forjado no corpo não passa).
- O mesmo DTO valida nas duas pontas: o server na borda, o client antes de enviar e ao ler a resposta. Regra de formulário não é reescrita no client.
- Só ganha spec o DTO com regra própria (`transform`, `pipe`, `refine`, limite que é decisão do projeto); `z.string()` puro não se testa.

## Armadilhas

- `.extend()` num `z.strictObject` com `superRefine` lança no Zod 4: o `drawingDto` monta o objeto inteiro de novo a partir das mesmas peças (`freehandShape`, `fixedShape`) em vez de estender o `drawingShapeDto`. Builder genérico `<Extra extends z.ZodRawShape>` perde a inferência no `superRefine` (`unknown`); use as peças concretas.

- `z.string().trim().toLowerCase().pipe(z.email())`: a normalização vem **antes** do `pipe`; com `z.email()` direto, `' Ana@x.com'` é recusado em vez de normalizado.
