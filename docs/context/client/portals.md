# Client · portais

Os pares de portais na sala: comandos, estado confirmado, o contador de travessias, o desenho e os gestos no tabuleiro, a ferramenta, o painel e o menu do mestre e o desfazer. O contrato está em [`../contracts/cena.md`](../contracts/cena.md) (Portal) e a regra (encostar, entrar, chegar) em [`../game-core/portais.md`](../game-core/portais.md).

## Comandos

- `services/portal-commands.ts` — `PortalCommands` / `RealtimePortalCommands(sender)` sobre o `BoardCommandSender`: `createPortal(scope, conteúdo, hidden)` (o ok traz o id em `createdIds`), `updatePortal(scope, portalId, conteúdo, expect?)`, `setPortalHidden(scope, portalId, hidden)`, `deletePortal(scope, portalId, expect?)` e `crossPortal(scope, portalId, tokenIds)`. Sem `expect`, o payload não leva o campo.
- `PortalContent` é `{ name, color, a, b }`. Um `PortalDto` confirmado pode ser passado como conteúdo: o serviço deixa `id` e `hidden` de fora, porque o DTO do comando é estrito.
- O `TableBoardCommands` estende o `PortalCommands`, então os cinco chegam aos fluxos pelo `boardCommands` de sempre. O `TableBoardCommandsFake` grava cada um pelo nome do método.

## Recusas

Código → falha (`board-command-sender.ts`) → frase (`board-messages.ts`):

| Código                | Falha                 | Frase                                                    |
| --------------------- | --------------------- | -------------------------------------------------------- |
| `PORTAL_NOT_FOUND`    | `portal_not_found`    | "Esse portal não está mais na mesa."                     |
| `PORTAL_LIMIT`        | `portal_limit`        | "O grid já tem portais demais. Apague algum antes."      |
| `NOT_ON_PORTAL`       | `not_on_portal`       | "Para atravessar, o token precisa estar no portal."      |
| `PORTAL_ENDS_OVERLAP` | `portal_ends_overlap` | "Os dois lados do portal não podem ocupar a mesma casa." |

Na travessia use `portalCrossFailureMessage`: `no_free_cells` vira "Não há casa livre na saída. Espere alguém sair e tente de novo." e `forbidden`, "Esse token não é seu.". O `boardCommandFailureMessage` mantém a frase de `no_free_cells` do "Adicionar jogadores" (o grid inteiro).

## Estado

- `board.portals` vem no snapshot. `portalChangesOf` (`stores/board-portal-reducer.ts`): `portal:created` entra no fim, `portal:updated` troca só o par (os outros mantêm o objeto), `portal:deleted` tira; id desconhecido só sobe a versão. Evento que não é de portal mantém **a mesma referência** de `portals`.
- Para o jogador, esconder chega como `portal:deleted` e mostrar como `portal:created`; o mestre recebe `portal:updated` nos dois.
- `token:teleportedMany` (`tokensTeleported`) troca as casas como o `token:movedMany`, aplica as pausas de patrulha antes e fecha o arraste remoto daqueles tokens. O evento não diz qual portal foi.
- `teleports` (`TeleportCounts`, na `BoardStoreState`, fora do `board`): quantas vezes cada token atravessou com este tabuleiro aberto; ausente = nunca. Só a travessia aplicada soma, e nenhum outro evento troca o objeto. É por ele que o renderer sabe que o token aparece na casa nova em vez de deslizar.
- Travessia guardada por um buraco de versão conta também quando o snapshot do resync já a traz: sem isso o token deslizaria até a saída e mostraria o caminho. Travessia que o client nunca recebeu (caiu a conexão) não tem como contar.

## Tabuleiro

- `renderer/portal-view.ts` (puro) — `portalViewsOf({ portals, viewer, tool, sightPreview, selectedPortalId, portalPreview, portalDraft })` → `BoardView.portals` `{ ends, link }`: duas `PortalEndView` por par (casas, cor, imagem, letra só para o mestre, `faded` no par escondido e no B ainda sob o ponteiro, `selected`), na ordem de criação, com o par em criação por cima. O escolhido, a linha entre os centros e o par em criação só aparecem para o mestre com a ferramenta. O arraste (`portalPreview`) vale com qualquer ferramenta, até o server responder.
- Em "Ver como jogador" (`sightPreview`), o mestre não vê as letras nem o par escondido, que também não abre menu. Com a ferramenta Portais ligada, vê tudo.
- A mesma entrada devolve **a mesma referência** (`WeakMap` pelo array de `portals`): quem monta a vista passa o array do store, sem `map`.
- `portalDraft { color, a, b }`: o A já posto e o B na casa sob o ponteiro (`null` fora do grid), 1×1, com `portalId: null`: não se pega nem abre menu, e o par de baixo recebe o clique.
- `pixi-portal-layer.ts` — `PixiPortalLayer`: acima do fundo e da grade, abaixo de **todos** os tokens (os da camada Fundo inclusive) e sob a névoa. Anel e véu na cor do par, na forma da área (redondo em 1×1, cápsula em 2×1), e a espiral, que a imagem substitui inteira quando chega (`portalImageSizeOf`). Escondido: tracejado e a 45%. Tudo em px de mundo, então o zoom não redesenha nada. Um `Container` por ponta: arrastar só move, e uma mudança redesenha só aquela ponta.
- `portal-gestures.ts` — `PortalGestures`, o aperto da ferramenta: clique no vazio → `portalSpotPicked { col, row }`; clique na ponta → `portalPicked { portalId }`; arraste a partir de 4 px → `portalMovePreviewed { portalId, side, cell }` uma vez por casa, com a ponta inteira dentro do grid, e `portalDropped { portalId, side, col, row }` ao soltar (também na mesma casa); Esc → `portalMovePreviewed` com `cell: null`.
- Rota do clique (`press-route.ts`): com a ferramenta, a ponta vence o token; de duas pontas na mesma casa, a mais nova. Com Selecionar, o aperto no portal é o do tabuleiro vazio. O botão direito do mestre (ou o dedo parado em Selecionar) abre `portalMenuRequested { portalId, x, y }` com qualquer ferramenta, depois de porta, luz e token.
- `BoardTool` `'portals'` (`board-tool-state.ts`): só do mestre, tira a seleção, dica `PORTAL_HINT`.
- Salto: `TokenView.teleports` vem do `teleports` do store. Mudou o número, o `PixiTokenLayer` põe o token na casa nova pelo caminho instantâneo do `glide`, sem sobra de animação; o movimento seguinte volta a deslizar. O `buildBoardView` precisa receber `teleports` **do mesmo estado** que os `tokens`: sem ele o token desliza até a saída.

## Ferramenta

`stores/portal-tool-flow.ts`, espalhado na `board-interaction-store` (estado `PortalToolState`, ações `portalToolActionsOf`). O que o canvas diz e não é comando passa pelo `pointer(intent)`: `portalPicked`, `portalMovePreviewed` e o B sob o ponteiro (`pointerHovered`).

- **Criar**: `putPortalEnd(casa, cena)`. O 1º clique guarda o A só neste client (`portalDraft`, com o `sceneId` dele), solta o par escolhido e troca a dica para `PORTAL_B_HINT`. O 2º manda **um** `portal:create`: pontas 1×1, sem nome, visível, na `portalColor`. No ok, o par novo fica escolhido. Recusa: a frase, e o A continua pendente. Enquanto o server não responde (`sending`), outro clique não manda nada e o B fica onde foi clicado.
- `portalColor` é a última cor confirmada num par, por aba de grid e em memória; começa em `violet`. `setPortalColor(cor)` (painel sem par escolhido) a troca, junto com a do A já posto; com o par a caminho (`sending`), a cor dele não muda.
- **O A some** com Esc, troca de ferramenta, perda do papel de mestre, saída do grid (`dropPortalDraft`, na limpeza do `useInteractionFollowsTable`), grupo levado a outro grid (`dropPreview` com outro `sceneId`; o snapshot do mesmo grid o mantém) e clique num par que já existe, que passa a ser o escolhido. Resposta que chega depois disso ainda entra no desfazer, mas não escolhe o par nem mexe no A seguinte.
- **Mover**: `movePortalEnd(par, lado, casa, cena)` manda o conteúdo inteiro com a ponta nova. Em cima da outra ponta (`portalPairFits`) ou fora do grid, volta com aviso e sem comando; na mesma casa, sem comando.
- **Editar**: `changePortal(par, mudanças)` responde se o par ficou com as mudanças; a recusa vai para a linha de status e para `refusal`. Valores iguais aos do par não mandam nada. Vai sempre com `expect`: uma edição feita antes de o evento da anterior chegar é recusada, em vez de desfazer a anterior calada.
- **Excluir**: `deletePortal(par)`, pelo Delete com o tabuleiro focado (`use-board-keyboard.ts`).
- Só leitura: nada é enviado, e o A já posto espera a conexão.

## Painel e menu

`features/portals/`. O `play-room-page.tsx` monta o painel e o menu; o `board-toolbar.tsx`, o botão "Portais (O)", depois de Luzes, só do mestre.

- `portal-intents.ts` — `routePortalIntent({ board, interaction, limits }, intent)`, chamado pelo `board-area.tsx`: leva o clique ao `putPortalEnd` e a soltura ao `movePortalEnd`, com o plano conferido antes. Devolve `true` no que era dele; o resto segue para o `pointer`. `pickPortal` escolhe o par e troca a linha de status.
- `room-portal-panel.tsx` — `RoomPortalPanel`, só com a ferramenta ligada. Procura o par em `board.portals`: se outro mestre o excluiu, volta ao estado sem par.
  - **Sem par** (`NextPortalFields`): o próximo passo, "Cor do par" e "N de M pares neste grid" (só os pares gravados; o A pendente não conta).
  - **Com par** (`PortalFields`, com `key` no id): nome, cor, tamanho e imagem de cada ponta, "Escondido dos jogadores" e "Excluir par".
- O painel com par é mais alto que a sala numa janela baixa: rola por dentro e para 4rem antes do pé do tabuleiro, onde fica a barra do chat. Com menos que isso, ela cobre o "Excluir par".
- Cada campo é um comando, ao sair dele ou no Enter (`use-confirmed-draft.ts`). Recusa: volta o valor confirmado, com o motivo embaixo. Valor igual ao confirmado não manda nada.
- `use-portal-pair-actions.ts` põe as edições em **fila**, cada uma sobre o par mais novo do store. Sem isso, largura e altura saídas em seguida levariam um `expect` velho e a segunda seria recusada.
- `portal-end-size.ts` — casas inteiras de 1 a 10, dentro do grid e sem cobrir a outra ponta; fora disso, a frase no campo e nenhum comando.
- Imagem: arquivo, link ou remover (`ImageSourceButtons`, propósito `portal`). Não há escolha entre as imagens que a mesa já tem.
- `portal-menu.tsx` — "Esconder dos jogadores"/"Mostrar aos jogadores", "Editar portal…" (liga a ferramenta e **depois** escolhe o par: trocar de ferramenta o solta) e "Excluir par". O foco volta para onde estava.
- Sem conexão, o painel fica desligado com os valores à vista, e do menu só "Editar portal…" funciona. No modo foco os painéis somem, e "Editar portal…" não mostra nenhum.

### Plano

`portal-plan-gate.ts`. As frases vêm do `planLimitMessage`, não do `countGate`, porque o teto 0 tem frase própria ("Portais não fazem parte do plano Grátis…").

- `portalCreateGate`: o grid além do plano, depois o teto de pares. `portalEditGate`: o par além do teto (pela ordem de criação) é só leitura, mas esconder, mostrar e excluir seguem livres.
- `use-portal-tool-lock.ts`: com teto 0 e **nenhum** par no grid, o botão fica desligado com a frase, e a tecla O volta a Selecionar. Havendo pares guardados de um plano melhor, a ferramenta abre para esconder ou excluir. A volta a Selecionar é o `useLockedToolDrop` (`use-grid-setup-lock.ts`), o mesmo das paredes.

## Pergunta de travessia

`stores/portal-crossing-flow.ts` (a fatia `PortalCrossingSlice` da `board-interaction-store`) e `features/portals/crossing-prompt.tsx`, montado pelo `play-room-page.tsx` para quem não é espectador.

- **Nasce** de um movimento próprio aceito pelo server, por arraste, setas ou junto de desenhos: o envio chama `noteConfirmedMove(moves, anchorId)`, e o `watchPortalCrossing(board, interaction)` pergunta quando alguém **entrou** numa ponta (`enteredPortal`). Andar dentro da ponta não pergunta de novo; movimento de outra pessoa, desfazer e a própria chegada da travessia também não.
- O evento do server chega antes do ok do comando. Se faltar um evento, a pergunta sai com a casa que o movimento pediu, sem esperar o resync.
- **Grupo**: uma pergunta só, pela primeira ponta em que alguém entrou (o token arrastado é visto antes dos outros); vai junto quem se moveu e está na mesma ponta. Sai alguém, a pergunta segue com quem ficou. Até 5 nomes, depois "e mais N".
- **Some** quando ninguém dela está mais na ponta, quando o par é excluído (ou escondido, para o jogador), na troca de grid, em "Ficar" e no Esc. Um movimento novo que entra em outra ponta troca a pergunta.
- **Recusa**: a barra fica aberta com o motivo (`portalCrossFailureMessage`) e "Atravessar" tenta de novo. Durante o envio ("Atravessando…"), "Ficar", "Atravessar" e o Esc não fazem nada. **Sem conexão**: o mesmo, e o texto diz que a mesa está reconectando; a volta limpa o motivo antigo.
- O mestre é perguntado também num par escondido; o jogador, não: ele não recebe o par.
- **Lugar**: acima da barra do chat (`bottom-16`), entre a barra de ferramentas e o painel; com o chat aberto no desktop, no alto (`top-14`). Fica em `z-10`, por cima das prévias de mensagem.
- Não rouba o foco nem trava o tabuleiro. Os botões usam `aria-disabled`, e não `disabled`, para o foco não se perder entre uma tentativa e outra; ao sumir com o foco dentro, a barra o devolve. Um `role="status"` sempre montado anuncia a pergunta.
- **"Atravessar portal"** (`token-portal-item.tsx`, o primeiro item do menu do token) aparece com o token encostado numa ponta (`touchedPortal`) e envia na hora, com os alvos do menu que estão nela. É a volta de quem escolheu "Ficar".

## Desfazer

`lib/portal-edit-history.ts` (ops `portalAdded`, `portalRemoved`, `portalChanged`, um par cada, com a inversa e a troca de id) e `stores/portal-edit-ops.ts` (`runPortalOp`), chamados pelo `edit-history.ts` e pela `table-edit-store.ts` como as luzes. Excluir e editar levam o conteúdo esperado (`stale_undo` tira a entrada). Desfazer uma exclusão recria com nome, cor, tamanhos, imagens e escondido, e o id novo substitui o antigo no resto das pilhas. Atravessar e esconder/mostrar não entram na pilha.

## Armadilhas

- **Esconder fica fora do desfazer:** criar um par, escondê-lo, desfazer a criação e refazê-la traz o par **visível** aos jogadores (o `portalAdded` guarda o `hidden` de quando nasceu).
- **`selectedPortalId` pode apontar para um par que não existe mais:** quem o limpa é o `deletePortal`, o Esc e a troca de ferramenta, não o evento. Par que some por Ctrl+Z ou por outro mestre deixa o id e a linha de status para trás: procure sempre em `board.portals`.
- **A ordem dos pares do jogador pode divergir da do server:** mostrar um par escondido chega como `portal:created` e vai para o fim de `portals`, até o próximo snapshot. Só muda algo no empate do `touchedPortal` (dois pares com a mesma área sob o token).
- `board-interaction-store.ts` está no teto de 500 linhas: estado novo da ferramenta ou da travessia entra na fatia (`portal-tool-flow.ts`, `portal-crossing-flow.ts`), não nele.

## Ponta a ponta

`e2e/test/portals.spec.ts` (grupo `scene`, ~1 min com o boot: `--project=scene --workers=1 portals`), helpers em `e2e/test/support/portals.ts`. A Bia é a mestra, no Narrador (o `setPlanOf` do admin; o `afterEach` exclui as mesas do spec, porque esse plano só aceita 3 e a quarta trava o "Nova mesa", e a devolve ao `amigo_do_dono`), e o Caio controla a Lyra; as duas janelas são `WIDE_ROOM`. O A é 2×1 em (7, 4) e o B, 1×1 em (12, 8).

- **Ida e volta**: a Bia põe, nomeia e alarga o par; o Caio passa a ver as três casas, para na segunda casa do A, lê "Atravessar Escada da torre?" (a Bia não) e sai no B nas duas telas; "Atravessar portal" o traz de volta à casa (8, 4), a do centro do 2×1. Chegar não pergunta.
- **"Ficar"**: a Lyra fica, a pergunta some e andar dentro do A não pergunta de novo.
- **Esconder**: as três casas somem da tela do Caio, parar ali não pergunta e o menu do token não tem "Atravessar portal". Mostrado de novo, o mesmo movimento pergunta: é o controle do silêncio.
- "Sem pergunta" se confere pelo `crossingQuestionOf`, com `includeHidden`: um menu aberto esconde o resto da página dos papéis, e a ausência passaria à toa.
- O canvas não tem DOM: "ver" o portal é o `violetAt`, o quanto a casa puxa para o violeta (0,004 vazia, de 0,042 para cima com portal; o corte é 0,02). Vale para a cor padrão do par e para casa sem token em cima.

## Testes

Pergunta de travessia: `test/stores/portal-crossing-flow.spec.ts`, `test/features/portals/{crossing-prompt,token-portal-item}.spec.tsx` e, na sala, `test/features/board/play-room-page-crossing.spec.tsx`; mesa de apoio em `test/support/portal-table.ts` (`PortalTable`).

Painel, menu e rota do clique: `test/features/portals/{portal-panel,portal-menu,portal-intents}.spec.*`; na sala inteira, `test/features/board/play-room-page-portals.spec.tsx` e os casos de portal do `board-toolbar.spec.tsx`.

`test/services/portal-commands.spec.ts`, `test/stores/board-portal-reducer.spec.ts` (pela `createBoardStore`), e os casos de portal em `board-events.spec.ts`, `board-command-sender.spec.ts` e `board-messages.spec.ts`. Fixtures em `test/support/portal-fixtures.ts`: `towerStairsContent()`, `towerStairs()` (2×1 em (5, 4) ↔ 1×1 em (12, 8), violeta) e `cellarHatch()` (sem nome). No tabuleiro: `test/renderer/portal-view.spec.ts`, `pixi-portal-layer.spec.ts`, `portal-gestures.spec.ts`, e os casos de portal em `press-route`, `primary-press`, `pixi-token-layer`, `token-view` e `board-view`. Na ferramenta e no desfazer: `test/stores/portal-tool-flow.spec.ts`, `test/stores/portal-edit-ops.spec.ts`, `test/lib/portal-edit-history.spec.ts`, e os casos de portal em `table-edit-store`, `board-tool-state`, `board-shortcuts`, `table-role`, `board-keyboard` e `use-interaction-follows-table`.
