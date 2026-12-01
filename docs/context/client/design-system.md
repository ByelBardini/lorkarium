# Design system do client

Identidade visual do Lorkarium, em tokens de `client/src/index.css` (variável CSS no `:root`, exposta ao Tailwind pelo `@theme inline`). Referência visual: `docs/pages/login/Main.dc.html` e `docs/pages/home/Home.dc.html`. Tema único, escuro (`color-scheme: dark`). O que evitar, a interação, o texto e os estados que toda tela precisa ter: [`interface.md`](interface.md).

## Cores (classe Tailwind → valor)

| Papel                            | Classe                                    | Valor     |
| -------------------------------- | ----------------------------------------- | --------- |
| Painel mais fundo (ilustração)   | `bg-panel`                                | `#0C0E11` |
| Fundo da página                  | `bg-background`                           | `#101216` |
| Superfície elevada, campo        | `bg-card`                                 | `#15181D` |
| Superfície interativa            | `bg-muted` / `bg-secondary` / `bg-accent` | `#1B1F25` |
| Texto principal                  | `text-foreground`                         | `#EAE5DA` |
| Rótulo de campo                  | `text-label`                              | `#D5D0C4` |
| Texto secundário                 | `text-muted-foreground`                   | `#A9A497` |
| Placeholder (~5,5:1)             | `placeholder:text-placeholder`            | `#8A8F99` |
| Acento, foco                     | `bg-primary` / `ring` / `outline-ring`    | `#C5A46D` |
| Acento em hover                  | `hover:bg-primary-hover`                  | `#D4B57E` |
| Texto sobre o acento             | `text-primary-foreground`                 | `#15130F` |
| Borda de campo                   | `border-input`                            | `#303640` |
| Borda de seção                   | `border-border`                           | `#23272E` |
| Divisor fino                     | `bg-divider`                              | `#262B33` |
| Erro: borda e decoração (~4,4:1) | `border-destructive`                      | `#B5654F` |
| Erro: **texto** (~6:1)           | `text-destructive-text`                   | `#D0806A` |
| Barra abaixo de zero             | `bg-bar-negative`                         | `#D6455D` |
| Barra acima do máximo            | `bg-bar-over`                             | `#EAE5DA` |

### Status da mesa (`statusToneClass`, só tokens existentes)

| Status        | Classe                  | Por quê                           |
| ------------- | ----------------------- | --------------------------------- |
| Em construção | `text-chart-2` (aço)    | preparo, neutro frio              |
| Recrutando    | `text-chart-4` (musgo)  | aberta, "pode entrar"             |
| Em andamento  | `text-primary` (ouro)   | o estado vivo leva o acento único |
| Finalizada    | `text-muted-foreground` | encerrada, recua                  |

O `StatusBadge` pinta ponto (`bg-current`) e rótulo na mesma cor; o rótulo sempre diz o status.

## Tipografia

- `font-sans`: Hanken Grotesk (corpo, formulário, botão).
- `font-display` (= `font-heading`): Cormorant Garamond, só títulos e manchete (itálico disponível).
- `font-brand`: Cinzel, só o wordmark `LORKARIUM` (`tracking-[0.32em]`).
- `font-mono`: JetBrains Mono, fórmulas e notação de dados (`l` e `1` distintos; a Consolas do Windows os confunde), sem ligaduras (`>=` não vira ≥).
- Fontes self-host por `@fontsource-variable/*` (sem chamada ao Google).

## Forma e foco

- `--radius` **0.25rem (4px)**, uma escala só no produto: botão, campo, diálogo, menu e tooltip em `rounded-lg`/`rounded-md` (4px ou menos). Superfícies (lista, faixa, miniatura, capa) são **retas**. Nenhum `rounded-full`, exceto o rádio (o círculo é o que diz "escolha uma") e as duas exceções da conta: a **foto ou as iniciais da pessoa** (`UserAvatar`, o círculo diz "pessoa") e as **8 cores da pessoa** como rádio na tela da conta. Também é redondo o **ladrilho "Cor personalizada"** (`CustomColorTile`): fica na mesma fileira das bolinhas de cor e não pode destoar delas. Dentro do popover também são círculos as cores salvas e a amostra ao lado do código. Na fileira quadrada de tons da capa (`CoverPicker`), o ladrilho é `rounded-md`, como os vizinhos.
- Foco de botão e checkbox: `outline-2 outline-offset-2 outline-ring` (anel dourado afastado). Campo de texto: `border-primary` + `ring-3 ring-ring/20`.
- `Input`: 48px (`h-12`), `bg-card`, texto 15px. `Button` `size="xl"`: 50px, 15px semibold; `variant="default"` dourado; `variant="outline"` é o botão secundário (borda `input`, texto `label`, hover dourado).
- `Checkbox`: 18px, marcado em dourado. `Switch` (`ui/switch.tsx`, sobre o `radix-ui`, escrito à mão sem o `shadcn add`): 42 × 24, trilho `input`, ligado em dourado com o botão escuro, sem sombra; a pílula é a forma que diz "liga/desliga" (exceção, como o rádio). `Slider` (`ui/slider.tsx`, também à mão sobre o `radix-ui`: o `shadcn add slider` instalaria pacote): trilho de 6 px em `input`, a parte cheia em dourado, o botão de 16 px escuro com anel dourado, foco no `outline` dos outros controles, sem sombra; o `role="slider"` é do botão, então `aria-label`/`aria-labelledby`/`aria-valuetext` vão para ele (a "Opacidade" da aura). `Alert variant="destructive"`: fundo `destructive/10`, borda `destructive/60`, texto `destructive-text`.
- Liga/desliga num formulário: `SwitchField` (`components/switch-field.tsx`) — rótulo (`text-sm text-label`) e frase (`text-xs text-muted-foreground`, a descrição do `Switch` por `aria-describedby`) à esquerda, a chave à direita no topo da linha. Usar no lugar do checkbox quando o controle liga ou desliga uma preferência (Grid visível, Movimento livre); o `Checkbox` fica para marcar itens de uma lista ou aceitar um termo. O `DeviceSwitch` de "Minha conta" segue no `SettingsRow` da conta, fora de diálogo.
- `ImagePicker` (`components/image-picker.tsx`): a prop `preview` escolhe a imagem escolhida — `'thumb'` (padrão, miniatura de 64 px) ou `'large'` (a largura da coluna em 4:3, `object-contain`, para o fundo da cena); em `'large'` sem imagem fica um espaço `bg-muted` 4:3 no mesmo lugar, para escolher a imagem não empurrar o formulário.
- Altura cheia de tela: `h-app`/`min-h-app` (`index.css`; descontam a barra do app desktop pelo `--title-bar-height`, 0 no navegador), nunca `h-svh`/`min-h-svh`; camada `fixed` presa no topo usa `top-(--title-bar-height)` ([`title-bar.md`](title-bar.md)).
- O autofill do Chrome é neutralizado no `index.css` (fundo `card`, texto `foreground`).
- Cursor: o `@layer base` do `index.css` dá `cursor-pointer` a todo `button` e `[role=button]` habilitado e `cursor-not-allowed` ao `button:disabled` (o preflight do Tailwind v4 volta o botão para `default`). Não repetir `cursor-pointer` em botão.

## Regras anti-template

- Sem gradiente decorativo, sem glassmorphism, sem sombra: elevação é superfície mais clara. Os componentes shadcn instalados perdem `shadow-*` e `backdrop-blur`; o overlay de diálogo e gaveta é `bg-black/70`.
- Card só para item heterogêneo e acionável; itens iguais (mesas) são **lista** em linhas de largura total, separadas por fio (`border-divider`), sem caixa, sombra nem lift; o hover não pinta fundo (faixa de largura total parece solta): o nome fica dourado, a capa acende e surge a seta à direita. Blocos se agrupam por espaço, proximidade e tipografia ("structure should be felt, not seen").
- Nada de pílula: sem chip, badge ou contador arredondado; papel e status são texto (caixa alta espaçada, `tracking-[0.12em]`). Exceções combinadas, do exemplo do diálogo do token (`docs/pages/mesa/novo-token/`): o contador da aba "Barras" (badge redondo `bg-muted`) e o avatar de iniciais do jogador em "Quem controla" (círculo `bg-muted`); os botões de jogador continuam `rounded-md`.
- Cor de condição: o mestre escolhe uma de 12 da paleta (`src/lib/condition-colors.ts`, todas ≥ 4,5:1 sobre `card`) ou uma personalizada, que abaixo de 4,5:1 sobre `card` recebe um aviso e não é bloqueada; ela pinta o ícone e a borda da etiqueta por estilo inline (Tailwind não monta classe dinâmica). O seletor é um rádio de bolinhas redondas (a exceção do rádio). Sem cor, valem os tokens do tom. Exceção ao `rounded-full`: a **marca da condição** (`ConditionMark`) é um círculo com aro na cor — o badge do tabuleiro —, com o ícone ou a imagem do mestre dentro.
- Exceções do tracker de combate (`docs/pages/mesa/tracker/`): a **etiqueta de condição** (`condition-tag.tsx`) é uma caixa de 4px (`rounded-sm`, borda `primary/45` na benéfica, `destructive/60` na prejudicial e `destructive` cheia com fundo `destructive/15` na incapacitante) com ícone, nome e rodadas — a condição precisa ler de relance numa linha cheia; e a **linha da vez** no tracker ganha fundo `primary/10` junto do traço dourado de 2px à esquerda (a vez é o que a mesa inteira procura). O anel do avatar no painel (`TokenAvatar`) é um `box-shadow` de 2px na cor do lado, o mesmo anel do tabuleiro, não sombra de elevação.
- Exceção da prévia da mesa (`CampaignPreviewCard`, de `docs/pages/home/modal-nova-mesa/`): avisos de conteúdo e tags em etiquetas de 4px (`rounded-sm`): aviso com borda `destructive/60` e texto `destructive-text`, tag em `bg-muted` — o jogador precisa ler os avisos de relance antes de entrar; "Mestre" e o status ficam sobre a capa em faixas retas `bg-panel/85`.
- Exceção do **juggernaut** na aba "Na mesa" (ver [`table-roles.md`](table-roles.md)): o vermelho `destructive` aqui **não é erro**, é o aviso de que um admin tem poder de dono na mesa — título da seção e selo em `text-destructive-text`, contorno do avatar `outline-destructive`; o selo sempre diz "Juggernaut" em texto.
- Exceção do **selo do plano** (`components/plan-seal.tsx`, a regra em `lib/plan-seal.ts`): ícones **próprios** (`components/plan-seal-icons.tsx`, não `lucide-react`), desenhados no traço da logo — só retas e facetas, `fill="none"`, `stroke="currentColor"`, traço 2 em viewBox 24, junção e ponta redondas; a logo do Dono em viewBox 120, traço 7,5 e cristais afastados (não é o `logo-mark.svg`, que grudaria pequeno). Só o símbolo, sem texto, colado à direita do @ (`components/user-handle.tsx`) ou do nome onde a tela não mostra o @, da altura do texto (`size-[1.05em]`). Um selo por conta, o mais alto: Dono do Lorkarium (logo, `bone`), Admin (espada erguida, `ember`), Amigo do Dono (cálice, `rose`), Lenda (brasão, `gold`: o dourado fica para o plano mais alto), Narrador (pena, `steel`), Apoiador (chama, `violet`, o plano Apoiador). Cor por estilo inline de `memberColorCss`; `role="img"` com o nome em palavras e o mesmo nome no `title` ("Plano Lenda", "Administrador", "Dono do Lorkarium", "Apoiador"): a cor nunca diz sozinha. Detalhe em [`../plans/selos.md`](../plans/selos.md). A coroa "Dono"/"Mestre" da mesa (lucide, caixa alta) é outra coisa e não muda.
- `TabsTrigger`: o anel de foco (`outline` dourado de 2 px) é só do teclado. O Radix foca o gatilho por script no `mousedown`, e o Chrome acende o `:focus-visible` num foco por script: o gatilho guarda `data-pointer-focus` do `pointerdown` até o `blur`, e o anel vale só sem ele.
- Exceção da aba "Na mesa" (`docs/pages/mesa/na-mesa/`): a pílula dourada com quantos estão online no `TabsTrigger` (`rounded-full bg-primary/15 text-primary`, `aria-hidden`). O símbolo de presença é uma bolinha (cheia, vazada, apagada) em selo no canto do retrato/avatar — o círculo, como o avatar, é "uma pessoa".
- Exceções da aba "Dados" (`docs/pages/mesa/dados/`): o **contador** no botão do dado é um quadrado dourado de 18 px (`rounded-sm bg-primary text-primary-foreground`, `aria-hidden`, em cima à direita; a contagem chega ao leitor por `aria-describedby`), com o "−" de 24 px embaixo à direita; as **rolagens salvas** são etiquetas de 4px (`rounded-sm border-input bg-card`, hover `border-primary`), como as de condição; as **silhuetas dos dados** (`DieGlyph`, SVG próprio em `currentColor`) são ilustração do domínio, sem equivalente no `lucide-react`. O modo (Normal/Vantagem/Desvantagem) e o "Quem vê" usam o `SegmentField` com o escolhido em dourado — sem verde nem vermelho por modo. O 20 natural pinta o total de dourado e o 1 natural de `destructive-text`; no histórico, sempre com o selo em texto ("20 natural"), nunca só a cor (o aviso sobre o tabuleiro é `aria-hidden` e só pinta: o anúncio `sr-only` fala por ele). O aviso da rolagem sobre o tabuleiro é `bg-card` com borda, **sem sombra** (elevação por superfície).
- Exceção do **card de perfil** "Brasão" (`features/profile-card/`, ver [`profile-card.md`](profile-card.md)): moldura em degradê dourado (borda `border-box`), nome e rótulos em Cinzel (`font-brand`) maiúsculo com tracking, ornamento ◆ entre réguas douradas, atributos em caixas de 10px e o selo do plano em marca-d'água a 7% — o card é o brasão da pessoa, não um painel. O avatar ganha o anel dourado de 3px.
- Ponto de status só quando mapeia um estado definido, dito também em texto; nada de animação decorativa. O estado normal não se anuncia (a sala ao vivo não escreve "Ao vivo").
- Tela logada ocupa a largura toda ao lado do trilho, alinhada à esquerda (`w-full px-4 sm:px-8 lg:px-12`); nada de coluna centralizada com `mx-auto max-w-*`. Limite de largura só em parágrafo, pela leitura (`max-w-prose`).
- A moldura recua: o trilho é `bg-panel`, ícones de 16px, item ativo marcado por um traço dourado de 2px à esquerda (não caixa com borda).
- Um acento só (o dourado), usado com parcimônia: ação primária, foco, detalhe de ornamento.
- Serifa só em display e marca; corpo sempre na grotesca.
- Ilustração do próprio domínio (grid, tokens, barra de vida, rosa dos ventos), nunca herói genérico nem emoji como ícone; ícones de interface são `lucide-react`. As capas de mesa (`CampaignCover`) são SVG estático sobre grade dourada fraca, num dos 3 desenhos e num dos tons `chart-1..4` ou numa cor personalizada escolhidos pelo mestre (sem escolha, o desenho do id), ou a imagem que ele enviou (`object-cover`, decorativa).
- Erro nunca só por cor: texto ligado ao campo (`aria-describedby`) e `aria-invalid`.
