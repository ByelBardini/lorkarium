# Paredes e passagem (game-core)

Detalhe do hub [`../game-core.md`](../game-core.md).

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

- `blockedPassage(pontos, paredes)` → `{ legIndex, wallIndex } | null`: os pontos são os **centros** do token (origem, curvas, destino; `tokenCenter(posição, tamanho)`); o primeiro trecho que encontra uma parede que bloqueia passagem, e qual parede (índices das listas recebidas). Um ponto, nenhum ponto ou nenhuma parede → `null`. Sobre o `preparedWalls(paredes).movement` (só os baldes de cada trecho; vale a parede de menor índice que o trecho toca), ver [`game-core/visao-e-luz.md`](visao-e-luz.md).
- `legTouchesSegment(trecho, segmento)` — o trecho encontra o segmento **depois do seu início**: cruzar, encostar (o destino sobre a linha, a ponta da parede no meio do trecho) e correr colinear por cima contam; tocar só no ponto de partida não conta, para o token parado sobre a linha poder sair. Folga 1e-9 (as coordenadas são guardadas a 0,01, então a folga nunca fecha fresta real). É a mesma conta da linha de visão.
- A passagem é pelo centro: um token grande passa por fresta menor que ele (colisão da pegada é do §12).
