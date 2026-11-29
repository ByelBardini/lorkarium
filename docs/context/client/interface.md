# Client · princípios de interface

Hub: [`../client.md`](../client.md). O [`design-system.md`](design-system.md) diz **o que usar** (tokens, fontes, raio, exceções); este arquivo diz **o que evitar** e o que toda tela precisa ter. Lido por quem planeja tela, quem implementa fase de client, o `/construir-tela` e o `/refatorar-client`.

## Regras que a lente `interface` confere

A lente do driver do `/refatorar` (`--so interface`) só confere regra desta lista. Regra nova na lente entra aqui primeiro, com o id.

| Id                 | Nível | Acusa                                                                               | Não acusa                                                                           |
| ------------------ | ----- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `cor-crua`         | aviso | cor escrita no código: `bg-[#C5A46D]`, `text-[rgb(…)]`, `style={{ color: '#fff' }}` | token (`bg-primary`); cor que vem de dado (`style={{ color: member.color }}`)       |
| `raio-proibido`    | info  | `rounded-full`, `rounded-xl` e acima                                                | os arquivos das exceções do design system (lista abaixo)                            |
| `transicao-total`  | aviso | `transition-all`                                                                    | `transition-colors`, `transition-opacity`, `transition-transform`                   |
| `icone-sem-nome`   | aviso | `<Button size="icon…">` sem `aria-label`, `aria-labelledby` nem filho `sr-only`     | botão de ícone com qualquer um dos três                                             |
| `reticencias`      | info  | `...` em texto de JSX (`"Carregando..."`)                                           | `…`; o spread `...props`                                                            |
| `valor-arbitrario` | info  | tamanho e espaço fora da escala: `text-[13px]`, `p-[7px]`, `gap-[10px]`             | variável (`w-[var(--x)]`), grade (`grid-cols-[1fr_auto]`), `h-app`, `size-[1.05em]` |
| `estilo-inline`    | info  | `style` com literal fixo: `style={{ marginTop: 8 }}`                                | `style` com valor calculado (posição, tamanho medido, cor do usuário)               |

Exceções do `raio-proibido` (o círculo tem significado, ver o design system): `components/ui/radio-group.tsx`, `ui/switch.tsx`, `ui/slider.tsx`, `components/user-avatar.tsx`, `components/presence-dot.tsx` e `components/color-picker/`. `aviso` é deslize que tela nova não pode trazer; `info` é dívida conhecida (o `rounded-full` e o `text-[13px]` estão espalhados hoje) que tela nova evita e refatoração limpa quando passa por perto.

## Direção

A direção do produto já está escolhida e não se discute por tela: tema escuro, **ouro como acento único**, Cormorant Garamond só em título (`font-display`), Cinzel só no wordmark (`font-brand`), raio de 4 px, superfície reta, elevação por superfície mais clara (nunca sombra).

- Tela nova não traz cor, fonte, raio nem sombra novos. Precisou de um? É pergunta, e a resposta vira token no `index.css` e linha no design system.
- O que a tela tem de próprio vem do **conteúdo**: a capa ou a imagem da mesa, o retrato do token, a ficha, o mapa. Não de enfeite (ornamento, ilustração genérica, gradiente "de destaque").
- O dourado é escasso de propósito: a ação primária, o foco, o estado vivo (`Em andamento`), o item ativo. Se tudo é dourado, nada é.

## Anti-padrões

Cada um é o que faz uma tela parecer gerada. O porquê vem junto, porque é ele que decide o caso de fronteira.

- **Card dentro de card.** Caixa dentro de caixa é ruído: a hierarquia some e o espaço útil encolhe. Agrupar por espaço e fio. Certo: em `campaign-settings-sections.tsx` a `SettingsSection` é uma faixa separada por `border-divider`, sem caixa, e só o `SettingCard` (cada direito do jogador, que vale sozinho) é superfície.
- **Borda, sombra e gradiente juntos.** Três sinais para dizer "isto é uma superfície". Aqui é um só: `bg-card` sobre `bg-background`, borda quando separa.
- **Ícone decorativo em todo título.** Ícone que não ajuda a reconhecer uma ação é enfeite e cansa o olho. Título é texto (`font-display`); ícone fica no controle que ele nomeia.
- **Texto cinza sobre superfície colorida.** `text-muted-foreground` foi medido sobre `background` e `card`; sobre o acento ou um fundo tingido ele perde o contraste. Sobre cor, o par de texto dela (`text-primary-foreground`, `text-destructive-text`).
- **Badge colorido sem significado.** Cor que não mapeia um estado definido ensina o usuário a ignorar a cor. Status é texto com o tom do status (`StatusBadge`, `statusToneClass`), e o rótulo sempre diz o estado.
- **Pílula fora das exceções.** A pílula é a cara do template; aqui papel e status são texto em caixa alta espaçada. As exceções estão listadas no design system (rádio, switch, avatar, presença, cores, contador da aba "Na mesa").
- **Vidro e blur.** `backdrop-blur` custa no tabuleiro (PixiJS por baixo) e não combina com a superfície reta. Overlay é `bg-black/70`.
- **Número-herói sem contexto.** "128" grande no topo não diz nada. Número vem com o que mede e com o que comparar ("3 de 5 mesas do plano").
- **Emoji como ícone.** Renderiza diferente em cada sistema e não herda a cor. Ícone de interface é `lucide-react`; ilustração do domínio é SVG próprio em `currentColor` (`DieGlyph`, selos do plano). Emoji só onde é conteúdo (o chat).
- **Tudo centralizado.** Centralizar tudo tira o eixo de leitura. Tela logada é alinhada à esquerda e ocupa a largura (`w-full px-4 sm:px-8 lg:px-12`, como `account-page.tsx`); centro só em tela de um bloco só (login, splash).
- **Texto de enchimento.** "Gerencie suas configurações aqui" não ensina nada. A descrição da seção diz o que ela decide: "Quem consegue entrar e como.", "O que não tem volta." (`campaign-settings-sections.tsx`).
- **Toast para o que a tela já mostra.** Se o item salvo aparece na lista, o toast repete. Toast é para o que acontece fora da vista (o envio que terminou em outra aba).
- **Spinner de tela inteira.** Esconde o que já se sabe e faz a tela piscar. Carrega por região, com skeleton no formato do que vem (`FriendsListSkeleton`).
- **Modal para o que cabe na linha.** Renomear, ligar e desligar, escolher um valor: na própria linha. Diálogo é para o que precisa de foco ou confirmação (`DeleteCampaignDialog`, que pede o nome digitado).

## Interação

- **Teclado em tudo.** Enter envia o formulário, Esc fecha diálogo, menu e popover, a ordem do Tab segue a leitura. Controle custom tem papel e teclas do padrão ARIA dele; o Radix já dá isso aos componentes de `components/ui/`, por isso compor em vez de reescrever.
- **Foco do design system**, nunca `outline-none` sem substituto: botão e checkbox com `outline-2 outline-offset-2 outline-ring`, campo com `border-primary` e `ring-3 ring-ring/20`. Seção que recebe foco por âncora usa `tabIndex={-1}` e `outline-none` porque não é controle (`SettingsSection`).
- **Alvo de pelo menos 24 px** (44 px em toque). Ícone pequeno ganha área pelo botão, não pelo traço.
- **Todo controle tem hover, ativo, desabilitado e carregando.** Desabilitado diz por quê quando não é óbvio (o `hint` do `featureGate` em "Privada").
- **Botão carregando mantém o rótulo** e a largura, com o indicador ao lado; trocar "Salvar" por um spinner faz o botão pular e some com o que ele faz.
- **Destrutivo pelo `AlertDialog`** (com o nome do que some e "não tem volta") **ou com desfazer**. Nunca um clique só.
- **Status por `aria-live`**: o que muda sem o usuário pedir (salvo, reconectado, falhou) é anunciado. `role="alert"` só para erro que interrompe (`FriendsListFailure`).
- **Nunca bloquear colar**, nem em senha ou código. A tela de imagens convida a colar ("Solte, cole (Ctrl+V) ou clique.").

## Texto

- Reticências `…` e aspas curvas (“ ” ‘ ’), nunca `...` e `"`.
- `tabular-nums` em número que muda no lugar (contador, HP, total do dado, tempo), para não tremer (`OnlinePill`).
- Botão é verbo com objeto: "Criar mesa", "Excluir mesa", "Trazer de volta". Nunca "OK", "Sim" ou "Enviar" solto.
- Erro diz o que aconteceu e o que fazer: "Sem conexão. Tente de novo.", não "Erro". Ligado ao campo por `aria-describedby`, com `aria-invalid`.
- Unidade com espaço inseparável: `20 MB`, `5 m`, `30 s` (` ` no código).
- Frase com só a primeira maiúscula, em título, botão e aba: "Minha conta", "Zona de perigo". Caixa alta só pelo estilo (`uppercase tracking-[0.12em]`), nunca digitada.

## Movimento e layout

- Animar só `transform` e `opacity` (no máximo cor, por `transition-colors`). Largura, altura e posição animadas recalculam o layout a cada quadro.
- 150 a 250 ms, saída suave (`ease-out`). Nada elástico, nada que quique.
- Todo movimento respeita `prefers-reduced-motion` (`motion-reduce:transition-none`, como `ui/switch.tsx`).
- Nenhum salto de layout: imagem com tamanho reservado (`aspect-*` ou largura e altura), skeleton com a forma do que vem, mensagem de erro em espaço já reservado ou abaixo do campo sem empurrar o botão.
- Espaço na escala do Tailwind (`gap-3`, `px-4`, `py-6`). Ritmo da tela: grupos por espaço (`gap-14` entre as seções da aba Segurança em `account-page.tsx`), itens por fio.

## Estados obrigatórios

Toda tela e toda região que carrega dado tem os cinco, e quem planeja uma tela nova desenha cada um:

- **Vazio que ensina a próxima ação**: o que falta e o caminho que resolve ("Nenhuma mesa com “…”. Confere o nome ou entra com um código.", de `campaign-list.tsx`), nunca só "Nada aqui".
- **Carregando**: skeleton no formato do conteúdo, na região que espera, não na tela.
- **Erro com ação**: a frase e "Tentar de novo" (`FriendsListFailure`, `LoadErrorScreen`).
- **Desconectado e reconectando**: o tempo real cai; a tela diz e continua legível ("Reconectando ao servidor…" da splash), e o comando enviado nessa hora não finge que passou.
- **Comando recusado pelo server**: o server é a autoridade. A tela volta ao estado confirmado e diz por que a ação não passou, perto de onde ela foi feita.

## Arquitetura da tela

- **Compor as primitivas** de `components/ui/` (`Button`, `Input`, `Select`, `Switch`, `Tabs`, `AlertDialog`) e os compostos de `components/` (`FormField`, `SegmentField`, `PasswordField`) em vez de `div` estilizada. Faltou primitiva: `pnpm exec shadcn add` e ajuste aos tokens ([`regras-arquitetura.md`](regras-arquitetura.md)).
- **Variante pelo `cva` do componente.** A mesma `className` em três lugares é variante que não foi nomeada. Hoje `OnlinePill` e `TrayPartsPill` (`room-panel.tsx`) repetem a mesma classe; o terceiro uso é a hora de extrair.
- **Cor só por token.** Cor do usuário (membro, condição, capa) é a única que entra por `style`, porque o Tailwind não monta classe dinâmica.
- **Nenhum valor arbitrário** fora de um token ou de uma medida que só existe ali (a largura do trilho, `right-[46px]`). Os corpos `text-[13px]` e `text-[15px]` de hoje são a dívida que a lente lista como `info`; tela nova usa a escala (`text-xs`, `text-sm`, `text-base`) ou o tamanho que a primitiva já traz. Criar token de tamanho é pergunta.
- **Sem `style` inline** salvo valor calculado: posição sobre o tabuleiro, tamanho medido, cor do usuário.
- **Estado confirmado × local** como em [`regras-arquitetura.md`](regras-arquitetura.md): dado de tela por `loader`/`action`, tempo real pelo store; a tela desenha o confirmado e marca o pendente.

## O que a lente confere

As sete regras da tabela do topo, em `className` literal, `cn(…)`, `cva(…)` e `clsx(…)` (interpolação não é lida), inclusive em `components/ui/`, que as outras categorias do driver pulam como gerado. O portão de uma fase de client roda `node .claude/skills/refatorar/driver.mjs <pasta> --so interface --min aviso`: achado `aviso` novo é vermelho; o que já existia antes não.

A lente lê também o `style={{ … }}` de objeto literal (cor literal é `cor-crua`; outro literal é `estilo-inline`) e o texto de JSX e de atributo (`reticencias`). O `icone-sem-nome` olha a tag que termina em `Button` com `size="icon…"`; com `{...props}` no botão ela não acusa, porque o nome pode vir pelo spread. Fora do client a lente fica em silêncio.

Linha de base em 2026-11-28 (`driver.mjs client/src --so interface`): **10 `aviso`**, todos de antes da lente — 9 `cor-crua` (`campaign-cover.tsx` com `bg-[#13161b]`; o dourado claro `#efe3c8`/`#e8c88e`/`#5a4528` em `profile-card/profile-card-parts.tsx` e `profile-card/profile-lookup-field.tsx`) e 1 `transicao-total` (`components/ui/button.tsx`); nenhum `icone-sem-nome`. Em `info`: 365 `valor-arbitrario` (301 são `text-[…]`), 54 `raio-proibido` e 1 `estilo-inline`. É o ponto de partida, não a meta.

## O que só a leitura confere

Todo o resto deste arquivo: card dentro de card, ícone decorativo, texto de enchimento, os cinco estados, verbo no botão, erro que diz o que fazer, ordem do Tab, alvo mínimo, salto de layout. Quem revisa a tela lê esta lista contra o mockup e contra a tela rodando.

## Armadilhas

- `transition-all` vem do `shadcn add` (o `Button` traz): trocar pela propriedade que muda ao ajustar o componente aos tokens.
- **Mockup fora do working dir não publica.** A saída padrão do build de mockup (`%TEMP%/lorkarium-mockup/<slug>`) é recusada pelo `publish_files` ("only files this session is allowed to read can be attached"). Gere em `docs/plans/<slug>/.mockup`, que está no `.gitignore`.
- **A lente compara por chave, não por linha.** O portão do `/executar-plano` guarda a saída de `--so interface --min aviso` antes da onda e só trata como vermelho o achado novo pela chave `arquivo · regra · trecho`: a edição desloca o número da linha, e comparar o texto cru acusaria os 10 avisos da linha de base como novos.
- **"Criando…" no botão** (`features/home/create-campaign-form.tsx`, também `features/admin/badge-sheet.tsx`) troca o rótulo no envio, contra "botão carregando mantém o rótulo". A troca vem de um ternário, que a lente não confere: só a leitura pega.
