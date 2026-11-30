# Game-core

Regra de jogo pura, calculada igual no server e no client. Vive em `packages/game-core/src/`, exportada por `@lorkarium/game-core` (`src/index.ts` reexporta tudo). Sem nenhuma dependência de runtime (nada de React, PixiJS, Fastify, Socket.IO ou `node:`). Specs em `packages/game-core/test/`, unit puro.

## Estrutura

- `src/cell.vo.ts` — a célula do grid (VO)
- `src/grid.ts` — distância entre células e pegada do token na cena
- `src/free-cells.ts` — as casas livres em volta de um ponto (onde nascem os tokens de "Adicionar jogadores")
- `src/token-size.vo.ts` — largura e altura do token (VO)
- `src/token-resize.ts` — a caixa do token (e de qualquer caixa com limites próprios) depois de arrastar uma alça
- `src/token-patrol.vo.ts` — a patrulha do token (rota, circuito ou ida e volta, velocidade, virar) e os limites (VO); `src/token-patrol.ts` — o ciclo casa a casa, a pose no instante e a rota na cena. Detalhe em [`game-core/patrulha.md`](game-core/patrulha.md)
- `src/token-form.ts` — `formBoxIn(cena, caixa, tamanho)`: a caixa do token ao trocar de forma; o canto de cima à esquerda fica e recua para dentro da cena só o que o tamanho novo pede (sem paredes nem colisão, §12); tamanho fora dos passos → `RangeError` do `tokenSize`; maior que a cena → `RangeError` citando "3×3" e "scene 2×2"
- `src/token-initials.ts` — `initialsOf(nome)`: as iniciais do token (primeira letra das duas primeiras palavras que não são conectivo, ou as duas primeiras letras de uma palavra só; "Ogro das Cinzas" → "OC"). O server a usa no personagem criado ao virar jogador; o client (avatar, chat, formulário do token) importa a mesma daqui (não há cópia no client)
- `src/folder-tree.ts` — `folderPlacementOf(pastas, { folderId, parentId }, máximo)` (`fits`/`unknown`/`cycle`/`tooDeep`; a subárvore inteira conta) e `folderLevelOf`: a regra das pastas aninhadas (salvas no server e `canDrop` do client)
- `src/drawing-box.vo.ts` — a caixa do desenho em casas fracionárias (VO)
- `src/map-region.vo.ts` — a geometria de uma região de mapa da biblioteca (VO), os limites do mapa, a área, o ponto de foco e a ordem de pintura
- `src/bar.ts` — ajuste de barra (PV e qualquer outra) e débito de várias de uma vez
- `src/bar-phase.ts` — a imagem da fase pela % da barra principal e a lista de fases que vale (forma ou token)
- `src/manifest-bars.ts` — o rótulo de barra comparável e as barras do manifesto da ficha que faltam
- `src/initiative.vo.ts` — o valor da iniciativa (VO)
- `src/initiative-order.ts` — a ordem de turno e o empate
- `src/turn.ts` — avançar e voltar turno, sair do combate, duração de condição
- `src/facing.vo.ts` — a direção do token (VO)
- `src/facing.ts` — ângulo até um ponto, encaixe, giro e vetor da direção
- `src/effect-area.vo.ts` — a área de efeito (gabarito de magia) por forma (VO) e a origem na cena
- `src/effect-area-cells.ts` — as casas que a área pinta, o ponto dentro da forma e a caixa dela
- `src/effect-area-shaping.ts` — o raio até o ponteiro, o giro e o deslocamento da área
- `src/wall.vo.ts` — a parede (tipo, forma, porta) e o que cada tipo bloqueia (VO)
- `src/wall-segments.ts` — os segmentos retos de uma parede
- `src/wall-erase.ts` — o que sobra de uma parede sem um dos seus trechos ou fora da caixa da borracha
- `src/passage.ts` — o trecho do caminho que uma parede barra e o centro do token
- `src/cone.vo.ts` — a abertura e o cone (VO); 360 = todo lado
- `src/view-field.ts` — o campo de um olho (cone + anel de 1 casa) e da lanterna, e a distância até a pegada
- `src/sight-area.ts` — o polígono que um olho enxerga (em volta ou no campo) e a linha de visão
- `src/token-sight.ts` — o alcance de visão, o olho, o nível de visão de um token e a porta vista
- `src/explored-map.vo.ts` — o mapa explorado (bits em 1/4 de casa), as faixas, a união e o recorte (VO)
- `src/sight-outline.vo.ts` — o contorno de uma imagem em casa unitária, com os tetos (VO)
- `src/sight-blocker.ts` — a forma do token que bloqueia a visão por caso e pose, as paredes dele e quem cada olho ou luz ignora
- `src/reach.ts` — a validação do alcance (plena e penumbra, de 0 a 100 casas) dividida entre visão e luz
- `src/light.vo.ts` — o alcance da luz e a luz do mapa (VO)
- `src/aura.vo.ts` — o raio (0 a 20 casas) e a opacidade (10 a 100%) da aura do token (VO)
- `src/lighting.ts` — a fonte de luz e o nível de luz num ponto
- `src/token-rights.ts` — quem cria, edita e exclui token pelas duas chaves da mesa (posse pelo autor)
- `src/table-seats.ts` — `TableSeat { role, owner, juggernaut }`; `hasOwnerPowers` e `isRoleLocked` (dono e juggernaut); `assignableRolesOf(ator, alvo)`: poder de dono põe qualquer um destravado em outro papel, o co-mestre só troca jogador ↔ espectador, ninguém mexe no dono, no juggernaut nem em si. Usado pelo `MemberRoleBo` (recusa) e pelos menus do painel "Na mesa" (client)
- `src/stable-hash.ts` — hash estável de um texto (capa da mesa, cor da pessoa)
- `src/member-color.ts` — as 8 cores da pessoa e a cor efetiva
- `src/dice-notation.ts` — a notação dos dados (`2d20kh1+5`, `4d6dl1`, `1d6!`, `1d20r1`, `8d10>=7`, `d%`), os limites e a forma canônica; `src/dice-roll.ts` — a rolagem em ondas (explosão, rerrolagem, manter/descartar, sucessos) até o total; `src/dice-advantage.ts` — as peças da rolagem (até 10, até 1000 dados) e a vantagem/desvantagem no primeiro dado. Detalhe em [`game-core/dados.md`](game-core/dados.md)
- `src/dice/natural-twenty.ts` — `countNaturalTwenties(result: DiceRollResult)` → quantos d20 caíram em 20 numa rolagem, contando todo dado lançado (o descartado da vantagem e o rerrolado também); d100 mostrando 20 não conta. É o que o server soma em `natural20_count` da conta.
- `src/dice-shapes.ts` — os poliedros dos dados com modelo (`DIE_KINDS`), faces, normais, âncoras e valores; `src/dice-rest.ts` — quaternion, a face em repouso (regra do d4) e o d100; `src/dice-frames.ts` — o trajeto em inteiros (30 quadros/s) e a pose no instante; `src/dice-box.ts` — a caixa da física pelo aspecto da janela (server simula, client encaixa). Detalhe em [`game-core/dados.md`](game-core/dados.md)

## Célula e grid

- `Cell` `{ col, row }` — a posição de um token a partir do canto superior esquerdo, em passos de **1/64 de casa** (`POSITION_STEP`) e ≥ 0 (um token de 0,5 fica em 1,5; um solto fora da casa, em 1,015625). 1/64 é 1 px do mundo a 100% e fração binária exata: `col * 64` nunca erra por arredondamento, o que aconteceria com centésimos. `isPositionStep(v)` responde se o valor é múltiplo do passo e ≥ 0. `cell(col, row)` devolve o valor congelado e lança `RangeError` citando o eixo e o valor recebido quando não é "multiple of 1/64 ≥ 0" (0,01, −1/64, NaN, Infinity). `sameCell(a, b)` compara pelo valor. O tamanho do token continua de meia em meia casa (`TokenSize`).
- `SceneSize` `{ widthCells, heightCells }` — tamanho da cena em casas.
- `cellDistance(a, b)` — distância em casas com a diagonal valendo 1 (Chebyshev): `(0,0)` → `(3,2)` = 3. É a régua do §3.2; outras regras de diagonal são do §12.
- `pathDistance(caminho)` — soma das pernas pelo `cellDistance` (a régua com curvas do arraste): `(0,0)` → `(3,0)` → `(3,4)` = 7; um ponto ou nenhum = 0.
- `pathCells(caminho)` — as casas por onde o caminho passa, uma por casa do `pathDistance` mais a origem (a trilha do arraste): cada perna anda 1 no eixo maior e espalha os passos do outro, então todo passo é vizinho (diagonal inclusa); `(0,0)` → `(3,1)` = `(0,0) (1,0) (2,1) (3,1)`; a curva aparece uma vez; meia casa anda de meia em meia. Numa perna fina, os passos do meio seguem de meia em meia sem passar do destino (senão sairiam da cena perto da origem) e o último passo cai **exatamente** no destino: `(0,0)` → `(2,015625, 0)` termina em `(2,015625, 0)`.
- `footprintFits(scene, origin, size)` — o token é um retângulo `size.width × size.height` ancorado no canto superior esquerdo (`origin`); cabe se `col + width ≤ widthCells` e `row + height ≤ heightCells`, cada eixo por si. Encostar na borda cabe (18,5 + 1,5 = 20). Sem colisão entre tokens (colisão é do §12).
- `TokenSize` `{ width, height }` — `tokenSize(w, h)` aceita múltiplos de 0,5 de `TOKEN_SIZE_MIN` (0,5) a `TOKEN_SIZE_MAX` (10); fora disso, `RangeError` citando o lado e o valor ("width 0.25 … multiple of 0.5 from 0.5 to 10"). O contracts repete os limites no `tokenSideLengthDto` (só depende do `zod`).

## Casas livres

- `freeCellsAround(centro, pegadas, ocupadas, cena)` → `Cell[] | null`: a casa (canto superior esquerdo) de cada `TokenSize` de `pegadas`, na mesma ordem, sem cobrir nenhuma caixa de `ocupadas` (`TokenBox[]`, os tokens já na cena; meia casa conta, encostar na borda não), nenhuma pegada já colocada (o que é posto ocupa para o próximo) nem sair da cena (`footprintFits`). Busca **anel a anel** pelo `cellDistance` em volta do centro; dentro do anel, a mais perto primeiro (ortogonais antes das diagonais) e, no empate, em sentido horário a partir da direita (como o `Facing`): três 1×1 em volta de (5, 5) livre → (5, 5), (6, 5), (5, 6). Os candidatos são o centro + passos inteiros, só dentro da cena (até 10 000 numa cena 100 × 100).
- Alguma pegada sem lugar → `null` (nunca lista parcial). Centro fora da cena → `RangeError` "Center cell (20, 5) is outside the 20 × 12 scene: expected col < 20 and row < 12."

## Redimensionar

- `TokenBox` `{ col, row, width, height }`, `ResizeHandle` (`n`, `s`, `e`, `w`, `ne`, `nw`, `se`, `sw`) e `resizeTokenBox(scene, box, alça, { x, y })` (o deslocamento em casas). **Lateral** estica só o seu eixo; **canto** escala os dois mantendo a proporção (`escala = 1 + crescimento / (largura + altura)`, onde o crescimento soma o deslocamento no sentido de cada eixo puxado). A alça oeste/norte move a origem e o lado oposto fica parado. Cada lado vai ao múltiplo do `step` mais perto (`RESIZE_STEP` = 0,5 por padrão; `step` 0 = livre, a prévia que segue o ponteiro) e fica entre 0,5, 10 e a borda da cena para onde é puxado; o canto limita a escala para nenhum lado sair disso (um 2×1 encolhendo para em 1 × 0,5). O client usa na prévia da alça; o server só confere o resultado pelo `footprintFits`.
- `resizeBox(scene, caixa, alça, delta, { step, min, max })` é a mesma conta com o passo e os limites por parâmetro (`ResizeLimits`); o `resizeTokenBox` chama com `{ step, min: 0,5, max: 10 }` e o Quadrado da área de efeito com `{ step: 1, min: 1, max: 100 }` (o lado puxado para na borda da cena, em casas inteiras).

## Desenho

- `DrawingBox` `{ x, y, width, height }` — a caixa de um desenho em **casas fracionárias** (x = 3,5 é o meio da quarta coluna), nunca em pixels: zoom e tamanho de pixel do renderer não movem desenho. `drawingBox(x, y, w, h)` devolve o valor congelado e lança `RangeError` citando o eixo e o valor quando não é "número finito ≥ 0" (NaN e Infinity também). Largura ou altura 0 vale (linha reta da mão livre).
- `boxFits(scene, box)` — cabe se `x + width ≤ widthCells` e `y + height ≤ heightCells`; encostar na borda cabe. A comparação é em centésimos (o desenho é guardado a 0,01), então `19,9 + 0,1` não estoura 20. É a regra que o client (corte antes do comando) e o server (`OUT_OF_SCENE`) dividem.
- `translateBox(box, dx, dy)` — a caixa nova deslocada; a original fica intacta; sair antes da origem lança o `RangeError` do `drawingBox`.

## Região de mapa

- `MapPoint` `{ x, y }` é uma **fração da imagem** (0 a 1, canto superior esquerdo em `{ 0, 0 }`), nunca pixel: a região sobrevive a qualquer tamanho de imagem, zoom e pan. `MapRegionGeometry` = `{ shape: 'polygon', points }` | `{ shape: 'pin', point }`.
- Limites (o contracts repete, porque só depende do `zod`): `MAP_NAME_MAX_LENGTH` e `MAP_REGION_NAME_MAX_LENGTH` 60, `MAP_REGION_DESCRIPTION_MAX_LENGTH` 500, `MAP_REGIONS_MAX` 300, `MAP_POLYGON_VERTICES_MIN` 3 e `MAP_POLYGON_VERTICES_MAX` 1024.
- `mapRegionGeometry(g)` confere e devolve uma cópia congelada (o tipo é mutável porque é também a forma do DTO e da coluna jsonb). Erro é `RangeError` com o valor: "Map polygon has 2 vertices: expected 3 to 1024.", "Map point (1.01, 0.5) is invalid: expected x and y from 0 to 1." (`NaN` e `Infinity` também) e "Map polygon has area 0: expected more than 1e-12 (not all on one line).". A folga de 1e-12 cobre o resto de arredondamento de pontos colineares e fica muito abaixo de um pixel do maior mapa (8192 px). Polígono que cruza a si mesmo não é recusado, só o de área zero.
- `polygonArea(pontos)` — área como fração do mapa, igual em sentido horário e anti-horário.
- `regionFocusPoint(g)` — onde centralizar a vista: o próprio pino ou o **centro de massa** do polígono (pesa a área, não a quantidade de vértices; num polígono muito côncavo, como um C, pode cair fora dele). Recebe geometria validada: polígono de área zero não tem centro.
- `regionsPaintOrder(regiões)` — a ordem de pintura, em lista nova: **maior primeiro**, para a menor sobreposta seguir visível e clicável; pino sempre por último; empate pelo id em ordem de code unit (sem `localeCompare`, que varia com o idioma e faria clientes diferentes pintarem diferente). Genérica no tipo da região (`PaintableMapRegion` `{ id, geometry }`), devolve os mesmos objetos.
- `mapRegionParents(regiões)` — `id → id` do menor polígono que contém a região inteira; só sobreposta fica de fora, e polígonos iguais não viram pais um do outro.

## Barra

Ajuste (`applyBarChange`, `adjustBarValues`), débito em lote tudo ou nada (`spendBars`), rótulo sem acento/caixa (`barLabelKey`), barras do manifesto que faltam (`missingManifestBars`) e fases da barra principal (`barPhaseImageOf`, `phaseListOf`): [`game-core/barra.md`](game-core/barra.md).

## Combate

- `initiative(valor)` — inteiro de −999 a 999 (`INITIATIVE_LIMIT`) ou `null` (ainda não rolou); fora disso, `RangeError` citando o valor e "−999…999".
- `orderCombatants(lista)` — do maior para o menor, sem iniciativa no fim, empate pela `tieOrder` (a ordem de entrada); `moveWithinTie(lista, id, 'up' | 'down')` troca a `tieOrder` com o vizinho **só** se tiver a mesma iniciativa (o ↑/↓ do mestre). `OrderEntry` = `{ id, initiative, tieOrder }`.
- `TurnState` `{ round, currentId }` — a vez segue o combatente, não a posição: mudar a iniciativa no meio da rodada não muda quem joga.
- `advanceTurn(ordem, estado)` → o próximo, e o primeiro com `round + 1` depois do último; `endedTurnOf` é de quem as condições contam agora (sem ninguém na vez, começa o primeiro e nenhum turno acaba). `retreatTurn` volta um (atravessando a rodada; o primeiro da rodada 1 fica) e não devolve condição expirada (§12). `nextAfterRemoval(ordemAntes, id, estado)`: quem sai na vez passa ao seguinte (o último na vez abre a rodada seguinte); sem ninguém, `currentId: null`.
- `tickAtTurnEnd(condições, rodada)` → `{ kept, expired }`: cada uma desce uma rodada no **fim do turno de quem a tem**; a da última rodada expira; `null` dura até ser removida. A aplicada **nesta mesma rodada** (`appliedRound === rodada`) não conta ainda: "Caído 1" aplicada na rodada 1 sai no fim do turno de quem a tem na rodada 2 (dura uma rodada inteira). `appliedRound: null` (aplicada fora de combate) conta desde o primeiro turno.

## Ciclo por rodada

Virada, escolha da próxima fase e ciclos ativos: [`game-core/ciclos.md`](game-core/ciclos.md).

## Direção

- `Facing` — para onde o token olha, em graus inteiros de 0 a 359: **0 = olhando para a direita** (a alça e a marca nascem do lado direito, longe do nome sob o token), crescendo no sentido **horário da tela** (90 = baixo, 180 = esquerda, 270 = cima). A imagem no 0 fica como foi desenhada. Com o eixo y para baixo, a rotação positiva do PixiJS aplicada à imagem bate com o número. `facing(valor)` lança `RangeError` citando o valor e "whole number from 0 to 359" (360, −1, 12,5 e NaN).
- `normalizeFacing(graus)` — arredonda e dá a volta: −90 → 270, 359,6 → 0 (nunca 360).
- `facingToward(de, para)` — a direção que olha de um ponto a outro (coordenadas de tela); o mesmo ponto → `null` (a alça mantém a atual).
- `snapFacing(graus, passo)` — o múltiplo de `passo` mais perto (o Shift da alça, 45°): 22 → 0, 23 → 45, 350 → 0.
- `turnFacing(atual, delta)` — gira e dá a volta (Q = −45, E = +45): 0 − 45 → 315.
- `facingVector(direção)` — o vetor unitário (`Vector2`) da direção: 0 → `{ x: 1, y: 0 }`, 90 → `{ x: 0, y: 1 }`. É onde ficam a marca e a alça.

## Patrulha

`tokenPatrol` (2 a 32 pontos, 0,25 a 4 casas/s de 0,25 em 0,25), `patrolCycle` (circuito ou ida e volta sobre o `pathCells`), `patrolPoseAt` (a volta até o `step`, depois o ciclo em loop; passo `floor(t × velocidade)`; a casa é o destino do passo em andamento; direção do trecho; tempo negativo vale 0) e `patrolFits` (o primeiro ponto fora da cena) moram em [`game-core/patrulha.md`](game-core/patrulha.md).

## Área de efeito

O gabarito visual de uma magia (formas, casas pintadas, raio, giro e deslocamento) mora em [`game-core/area-de-efeito.md`](game-core/area-de-efeito.md).

## Parede

| Tipo (`kind`) | Bloqueia visão (`blocksSight`)    | Bloqueia passagem (`blocksMovement`) |
| ------------- | --------------------------------- | ------------------------------------ |
| `wall`        | sim                               | sim                                  |
| `grate`       | não (vidro, grade)                | sim                                  |
| `curtain`     | sim (véu)                         | não                                  |
| `door`        | `closed`/`locked` sim; `open` não | idem                                 |

- `Wall` = a caixa do desenho (`x, y, width, height` em casas fracionárias) + `shape` (`line | freehand | rectangle | ellipse`) + `points` (`WallPoint` `[x, y]` relativos a `(x, y)`, só na reta e na mão livre; `null` nas outras) + `doorState` (`DoorState` `closed | open | locked`, só na porta).
- `wall(forma)` confere e devolve congelado; erro é `RangeError` citando o valor e o esperado: a caixa pelo `drawingBox`; "line has 3 points; expected 2", "freehand has 1 points; expected at least 2", "point (5, 0) is outside the 4 × 0 box", "rectangle width 0 … expected more than 0"; porta: "door must be a line; got rectangle", "door has doorState null; expected closed, open or locked"; não porta: "wall has doorState open; expected null". Folga de 1e-9 no ponto dentro da caixa.
- `wallSegments(parede)` → `Segment[]` (`{ from, to }` absolutos): reta e mão livre = um por par de pontos; quadrado = 4 lados fechados a partir do canto (x, y); círculo = `ELLIPSE_WALL_SEGMENTS` (32) na elipse inscrita na caixa, começando no ângulo 0 e fechando no primeiro vértice. A mesma parede dá sempre a mesma lista (client e server concordam).
- `wallWithoutSegment(parede, trecho)` → `Wall[]`: tira o trecho de índice `trecho` do `wallSegments`. Caminho aberto parte em dois (ou fica uma ponta); contorno fechado (quadrado, círculo, mão livre que volta ao início) **abre** ali, numa peça só que começa no vértice depois do trecho. Cada peça com 2 vértices vira `line`, com mais vira `freehand`, do mesmo tipo, ao centésimo; reta (e porta) não deixa nada. Índice fora → `RangeError` "Wall segment 4 is out of range: the wall has 4 segments." O server corta com ela e o client monta a pilha de desfazer com ela.
- `wallOutsideBox(parede, caixa)` → `Wall[] | null` (`EraseBox` `{ x, y, width, height }` em casas): cada trecho que a caixa cobre (borda inclusa; Liang–Barsky) é cortado **exatamente** na borda; o que segue ligado de um lado é uma parede só; contorno fechado abre onde foi cortado (a última peça emenda na primeira); peças de reta/mão livre do mesmo tipo (porta vira `wall`) ao centésimo, e lasca menor que 0,01 some. `null` = a caixa não pega nada (encostar só na ponta não pega): a parede fica como está; `[]` = a caixa cobre tudo.

## Passagem

- `blockedPassage(pontos, paredes)` → `{ legIndex, wallIndex } | null`: os pontos são os **centros** do token (origem, curvas, destino; `tokenCenter(posição, tamanho)`); o primeiro trecho que encontra uma parede que bloqueia passagem, e qual parede (índices das listas recebidas). Um ponto, nenhum ponto ou nenhuma parede → `null`. Sobre o `preparedWalls(paredes).movement` (só os baldes de cada trecho; vale a parede de menor índice que o trecho toca), ver [`game-core/visao-e-luz.md`](game-core/visao-e-luz.md).
- `legTouchesSegment(trecho, segmento)` — o trecho encontra o segmento **depois do seu início**: cruzar, encostar (o destino sobre a linha, a ponta da parede no meio do trecho) e correr colinear por cima contam; tocar só no ponto de partida não conta, para o token parado sobre a linha poder sair. Folga 1e-9 (as coordenadas são guardadas a 0,01, então a folga nunca fecha fresta real). É a mesma conta da linha de visão.
- A passagem é pelo centro: um token grande passa por fresta menor que ele (colisão da pegada é do §12).

## Cor da pessoa e capa da mesa

- `stableHash(texto)` — hash `×31` sem sinal de 32 bits (`'ab'` → 3105); não é para segurança. Base da cor automática e da capa padrão.
- `defaultCoverOf(campaignId)` (`campaign-cover.ts`) → `{ drawing, tone }`: a capa de quem nunca escolheu, `hash % COVER_DRAWINGS` (3) e `hash % COVER_TONES + 1` (4). O server devolve no `cover` da mesa sem escolha gravada; o client cai nela (`fallbackCoverOf`). O `campaignCoverDto` do contracts repete os limites 0..2 e 1..4.
- `MEMBER_COLORS` — `gold`, `steel`, `ember`, `moss`, `violet`, `rose`, `teal`, `bone`, nesta ordem (a das cores do ping de sempre); `MemberColor` é a união dos nomes. O hex mora só no client (`lib/member-color.ts`); o contracts repete os nomes no `memberPaletteDto`.
- `memberColorOf(userId, escolha)` — a escolhida ou, com `null`, `MEMBER_COLORS[stableHash(userId) % 8]`: quem nunca escolheu fica com a cor que o ping já dava. É genérica na escolha (`Choice extends string`), porque a escolha também pode ser um hex personalizado e o game-core não importa o contracts: devolve `Choice | MemberColor`, e com `null` literal só `MemberColor` (sobrecarga própria: a inferência de `null` cairia em `string`). O server manda a efetiva; o client desenha.

## Aura

- `auraRadius(r)` — de 0 a `AURA_RADIUS_MAX` (20) casas, finito; 0 = só a pegada do token. O raio conta **a partir da borda** (a emanação do D&D 2024/PF2e): a régua é o `distanceToBox` (euclidiana), não o `cellDistance`. O teto é nosso: aura de shader custa por pixel.
- `auraOpacity(p)` — inteiro de `AURA_OPACITY_MIN` (10) a `AURA_OPACITY_MAX` (100). As duas lançam `RangeError` citando o valor ("Aura radius 20.01 is invalid: expected 0 to 20 cells."). O contracts repete os limites no `tokenAuraDto`; o mapper do server e o formulário do client passam pelo VO.

## Posse do token

- `TableTokenRights` `{ create, delete }` — as duas chaves da mesa ("Jogadores criam e editam tokens", "Jogadores excluem os próprios tokens"); `TokenRightsViewer` `{ role, userId }`; `OwnedToken` `{ createdBy, characterId }`.
- `canCreateTokens(viewer, chaves)` — o mestre sempre; o jogador com `create`; o espectador nunca.
- `tokenRightsOf(viewer, chaves, token)` → `{ edit, delete }`: o mestre tudo; o jogador edita o token **ligado** a personagem quando está em `controllerIds` (sem depender das chaves; excluir o ligado segue do mestre) e, no token solto que **ele criou** (`createdBy`), cada direito fica atrás da sua chave (`create` → editar, `delete` → excluir); `createdBy` nulo no solto (token antigo) e o espectador → nada.
- O `TokenAuthorshipBo` do server recusa com ela e o client esconde os botões com ela (`lib/token-rights-of-viewer.ts`). Visão, luz e cone ficam fora do alcance do jogador — essa trava é do BO, não daqui.

## Visão e luz

O detalhe (cone e campo, polígono de visão, alcance, olho, nível de visão, porta vista, visão mágica, a luz, o bloqueador e o mapa explorado) mora em [`game-core/visao-e-luz.md`](game-core/visao-e-luz.md).

## Armadilhas

- Ordem e turno trabalham com combatentes (com `id`): não são VO. O driver acusa `vo-com-identidade` num `.vo.ts` com `id`; o VO é só o valor (`initiative.vo.ts`).
- A distância das áreas de efeito é **euclidiana** (do centro da casa até a forma) e **não** é a da régua (`cellDistance`, diagonal valendo 1). Não troque uma pela outra; unificar a regra de diagonal é do §12.
- Na união `EffectArea`, `RoundArea` tem `kind` união (`'circle' | 'smooth_circle'`): comparar o `kind` não estreita para fora dela. Estreite por `'facing' in area` (é o que separa `AimedArea`).
- A **fresta entre pontas** de parede quase encostadas deixa a visão (e a passagem) vazar: o raio passa entre as duas pontas. O game-core não fecha fresta; é o client que **gruda** a ponta nova no vértice vizinho ao desenhar (`WALL_GLUE_DISTANCE`).
- `doorSeenBy` deixa a porta de fora **pela referência** (o `exceto` do `lineOfSight`/`lightLevelAt`, sem copiar o array, que derrubaria a preparação): passe a mesma instância que está em `walls` (o `find` da lista), nunca uma cópia, senão a porta fechada esconde a si mesma.
