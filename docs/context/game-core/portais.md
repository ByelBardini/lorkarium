# Portais (game-core)

Detalhe do hub [`../game-core.md`](../game-core.md). Um portal é um par de pontas (`a` e `b`) no mesmo grid; a mesma conta diz, no server e no client, se um token encosta, se acabou de entrar e onde sai.

## Ponta e par (`src/portal.vo.ts`)

- `portalArea({ col, row, width, height })` → a caixa congelada, no formato do `TokenBox`, sempre na grade: canto em casa inteira ≥ 0 e lados inteiros de 1 a `PORTAL_SIDE_MAX` (10). Só os quatro campos ficam (a ponta do DTO traz também a imagem). Fora disso, `RangeError`: "Portal width 11 is invalid: expected a whole number from 1 to 10.", "Portal col -1 is invalid: expected a whole number ≥ 0."
- `portalPairFits(a, b, cena)` → as duas cabem no grid e não dividem casa; borda com borda cabe.

## Encostar e entrar (`src/portal-crossing.ts`)

- `PortalPair` `{ id, a, b }`; `PortalEnd` `{ portalId, side: 'a' | 'b' }`.
- `touchedPortal(token, portais)` → `PortalEnd | null`. Encostar é **sobrepor área** (`boxesOverlap`): borda com borda não conta, meia casa dentro conta. Em mais de uma ponta, vale a de **maior área sobreposta**; no empate, a primeira da lista. Por isso `portais` chega na ordem de criação: o desempate é pelo mais antigo e, no mesmo par, pela ponta `a`.
- `enteredPortal(antes, depois, portais)` → a ponta que `depois` encosta e `antes` não. Andar dentro da ponta e sair dão `null`; ir da `a` direto para a `b` entra na `b`. As pontas já encostadas saem da disputa **antes** do desempate: um token grande que segue num portal e alcança outro entra no outro, mesmo cobrindo mais do primeiro.

## Chegar

- `portalArrival({ exit, footprints, occupied, scene, walls })` → `Cell[] | null`, na ordem de `footprints`: o `freeCellsAround` em volta da casa que contém o centro da saída, só com as casas alcançáveis. Num lado par o centro cai entre duas casas e vale a da direita/de baixo (2×1 em (5, 5) → (6, 5)), sempre a mesma.
- A casa é o **canto superior esquerdo** do token, como no `freeCellsAround`: um 3×3 numa saída livre fica ancorado nela, não centrado.
- Alcançável = a perna do centro **dessa casa** até o centro do token não cruza parede que barra passagem (`blockedPassage`; porta fechada barra, aberta não). A perna não sai do centro geométrico da saída porque, num lado par, ele cai na linha da grade, onde ficam as paredes, e encostar no início da perna não conta como cruzar: o token poderia cair de qualquer lado.
- `walls` vai para o `blockedPassage` pela mesma referência: as paredes são preparadas uma vez por array. Não faça `map` nem `filter` nele por chamada.
- `null` quando algum não tem lugar (nunca lista parcial) ou quando o grid encolheu e o centro da saída ficou fora (sem lançar).
- `occupied` é decisão de quem chama: a função não sabe de camadas nem de quem está atravessando.
