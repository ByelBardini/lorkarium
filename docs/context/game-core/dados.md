# Game-core: dados

Detalhe do hub [`game-core.md`](../game-core.md). A regra dos dados é pura: o game-core lê a notação, conduz a rolagem em ondas e aplica vantagem; **quem rola** (física ou crypto no server) entra só com os valores. Server e client leem a mesma notação.

## Notação (`dice-notation.ts`)

- `parseDiceExpression(texto)` → `DiceExpressionTerm[]` (termos que se somam). `DiceTerm` `{ kind: 'dice', sign, count, sides, keep?, drop?, explode?, reroll?, success? }` e `NumberTerm` `{ kind: 'number', sign, value }` e `CustomDiceTerm` `{ kind: 'custom', sign: 1, count, code }` (dado personalizado da mesa); `sign` é `1 | -1`. `keep`/`drop` são `DiceSelection` `{ which: 'highest' | 'lowest', count }`; `explode`/`reroll`/`success` são `DiceComparison` `{ op, target }`. O modificador ausente **não existe** no objeto (não é `undefined`).
- Gramática (sem caixa: `D`, `KH` valem; espaço e tab só em volta de `+`/`-`):

  ```
  expressão := [+|-] termo ( (+|-) termo )*
  termo     := [N] 'd' (N | '%') modificador*  |  [N] 'd' código  |  N
  código    := letra (letra | dígito)*          (até 8; a letra logo depois do 'd' decide)
  modificador := 'k' ['h'|'l'] [N] | 'd' ('h'|'l') [N] | '!' [comparação] | 'r' [comparação] | op N
  comparação  := [op] N        op := '>=' | '<=' | '>' | '<' | '='
  ```

- **Precedência:** os modificadores grudam no dado antes da aritmética: `4d10dl2+2` é `(4d10dl2)+2`. A comparação logo depois de `!` ou `r` é deles; uma comparação solta é a de sucessos: `8d10!10>=7` explode no 10 e conta ≥ 7. Os modificadores vêm em qualquer ordem, cada um uma vez só.
- **Padrões:** `d20` = `1d20`; `d%` = `d100` (`sides: 100`); `k`/`kh` e `dh`/`dl` sem número = 1; `!` sozinho = explode no máximo (`{ op: '=', target: sides }`); `r` sozinho = rerrola o 1; `!5`/`r1` sem op = `=`. Sucesso exige op (`=6`, `>=7`).
- **Dado personalizado (`dice-notation-custom.ts`):** `4dF`, `dl8` (= `1dl8`), `2dL8+1d6+2`. O código engole letras e dígitos (`2dFkh1` lê o código `Fkh1`; o desconhecido é recusado na rolagem, não aqui) e fica **como foi escrito** (a caixa só é ignorada ao resolver). Não leva sinal negativo nem modificador; `dh`/`dl` depois das faces de um dado comum (`4d6dl1`) seguem modificador. Conta no teto de 1000 dados do `parseDiceParts`. `diceTermPositionsOf(texto)` → onde cada termo começa (depois do sinal), para apontar o termo recusado depois.
- `formatDiceExpression(termos)` escreve de volta na forma canônica (minúscula, sem espaço, `d%` → `1d100`, `!` quando explode no máximo); ler o resultado devolve os mesmos termos. O dado personalizado sai `NdCÓDIGO` com o código como foi escrito (`dF` → `1dF`). O `!` sozinho toma a comparação logo depois dele, então antes de um sucesso a face é escrita: `8d10!10>=7` fica `8d10!10>=7` (`8d10!>=7` explodiria em ≥ 7 e perderia o sucesso), e com `r` no meio volta o `!` sozinho (`8d10!r1>=7`). O `withAdvantage` e o `client/src/lib/dice-tray.ts` passam por aqui. `diceComparisonMatches(comparação, valor)` é o teste de explosão, rerrolagem e sucesso.
- `DICE_LIMITS` `{ maxDice: 1000, minSides: 2, maxSides: 1000, maxExplosions: 100, maxNumber: 9999, maxLength: 200 }`: teto técnico (protege o server), não regra de produto. O contracts não importa o game-core: se repetir um limite, repete o número.

### Erros

`DiceNotationError` (um `RangeError`) com `position` (o caractere onde a leitura parou) e `part` (`null` numa expressão; o índice da peça no `parseDiceParts`). As mensagens citam o valor e o esperado:

| Entrada                  | Mensagem                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------- |
| `''`, `'   '`            | `Dice expression is empty: expected a die or a number.`                                       |
| `'2d'`                   | `Expected the number of sides at position 2; got the end of the expression.`                  |
| `'1d6+'`                 | `Expected a die or a number after '+' at position 4; got the end of the expression.`          |
| `'abc'` / `'1d6 x'`      | `Expected a die or a number at position 0; got 'a'.` / `Expected '+' or '-' at position 4; …` |
| `'0d6'`, `'1001d6'`      | `Dice count 0 at position 0 is invalid: expected 1 to 1000.`                                  |
| `'1d1'`, `'1d1001'`      | `Dice sides 1 at position 2 is invalid: expected 2 to 1000.`                                  |
| `'6d6kh7'`               | `Keep 7 at position 3 on 6 dice is invalid: expected at least 1 and at most 6.`               |
| `'4d6dl4'`               | `Drop 4 … expected at least 1 and at most 3 (one die must stay).`                             |
| `'1d6kh1dl1'`            | `Keep and drop together at position 6: expected only one of them.`                            |
| `'1d6!!'`                | `Modifier 'explode' appears twice at position 4: expected it at most once.`                   |
| `'1d6!>=1'`              | `Explosion '!>=1' at position 3 on d6 always explodes: expected a target above 1.`            |
| `'1d6>=0'`               | `Target 0 at position 5 is invalid: expected 1 to 1000.` (alvo de 1 a 1000)                   |
| `'10000'`, `'1d6-10000'` | `Number -10000 at position 4 is out of range: expected -9999 to 9999.`                        |
| 201 caracteres           | `Dice expression has 201 characters: expected at most 200.` (posição 200)                     |
| `'-1dF'`                 | `Custom die 'F' at position 1 cannot be subtracted: expected a plus sign.`                    |
| `'2dABCDEFGHI'`          | `Custom die code 'ABCDEFGHI' at position 2 has 9 characters: expected at most 8.`             |
| `'4dF!'`, `'4dF>=2'`     | `Custom die 'F' takes no modifier at position 3: expected '+', '-' or the end; got '!'.`      |

O keep vai de 1 à quantidade de dados (`6d6kh6` vale, mesmo sem efeito); o drop deixa pelo menos um dado. A explosão que pegaria **toda** face é recusada (laço infinito); a que nunca pega (`1d6!>=7`) passa.

## Rolagem em ondas (`dice-roll.ts`)

Máquina de estados pura: `startDiceRoll(expressões, resolver?)` valida pelo `parseDiceParts` e devolve um `DiceRollStep`; `continueDiceRoll(estado, valores)` pousa os valores e devolve o próximo passo. Nenhum dos dois muta o estado recebido (o mesmo estado pode ser continuado duas vezes).

- `DiceRollStep` = `{ kind: 'pending', state, requests: DieRequest[] }` | `{ kind: 'done', state, result: DiceRollResult }`. Só números (`['+2']`) já nasce `done`.
- **Resolvedor:** `CustomDieResolver` = `(código) => CustomDieDefinition | null`; `customDieResolverOf(dados)` monta um sobre a lista da mesa, **sem caixa** (`dl8` acha `L8`). O `startDiceRoll` resolve todo termo personalizado no início (`resolveCustomDie`): código que a mesa não tem (ou rolagem sem resolver) → `DiceNotationError` `Dice part 1 ('1d6+2dX'): Custom die 'X' does not exist at this table (term at position 4).`, com `part` e `position` do termo; dado cujas faces não batem com a forma → `RangeError` `Custom die F has 5 faces: expected 6 for d6.` (número de faces pelo `customDieFaceCountOf`).
- `DieRequest` `{ part, term, sides, custom? }`: `custom` (o código do dado da mesa) só no dado personalizado, com `sides` = faces da forma (`4dF` → quatro `{ sides: 6, custom: 'F' }`). Os índices da peça e do termo e as faces (d100 → `sides: 100`; como lançar, dois d10 ou um modelo, é de quem rola). Os valores chegam **na ordem dos pedidos**, um por pedido; cada dado entra no fim do seu termo.
- **Ondas:** um dado que explode pede mais um do mesmo termo; um que cai na rerrolagem pede o substituto. O substituto não rerrola de novo (`r` rerrola **uma vez**: `1d20r1` com 1 e 1 dá 1), mas pode explodir; o dado extra da explosão pode rerrolar. Teto de `maxExplosions` (100) dados extras de explosão **na rolagem inteira**: o dado que pegaria a 101ª fica `kept`.
- **Manter/descartar** vale sobre todo o monte do termo (originais + explosões, sem os rerrolados), na hora de fechar: `2d6!kh1` com 6, 3 e 5 mantém só o 6. Empate: o dado anterior é o escolhido — no keep ele fica (`2d20kl1` com 5 e 5 mantém o 1º), no drop ele sai (`2d20dh1` com 5 e 5 descarta o 1º; só o keep tem spec).
- `DieStatus`: `rerolled` (trocado, não conta) → `dropped` (perdeu a seleção) → `exploded` (conta e gerou outro) → `kept` (conta), nesta precedência.
- **Sucessos:** com comparação solta, o termo vale a **contagem** dos dados contados que passam (`8d10>=7` com 7, 10, 3, 6, 7, 1, 9, 2 → 4; `+2` soma ao número: 6). `success` só existe no dado contado; o descartado e o rerrolado não têm.
- `DiceRollResult` `{ parts: RolledPart[], total }`; `RolledPart` `{ expression, terms, dice, total }` (`dice` = os dados de todos os termos, na ordem); `RolledTerm` = `{ kind: 'dice', term, dice, total }` | `{ kind: 'number', term, total }` | `{ kind: 'custom', term, dice, total }`; `RolledDie` `{ sides, value, status, success?, face?, custom? }`. O total do termo já leva o sinal (`10-1d4` com 3 → 7). É o que o mapper do server põe no `diceRolledDto` (rótulo é do server, não da regra).
- **Dado personalizado na rolagem:** o valor que volta (1 a `sides`) é o **índice da face + 1**; o `RolledDie` ganha `face` (0-based) e `custom` (o código do dado da mesa), sempre `kept`: não explode nem rerrola (não pede outra onda). O termo vale a soma dos `value` das faces simples, pela regra do `customDieTallyOf` (mista sem escolha e face vazia não somam); a contagem por símbolo e a escolha da mista ficam com quem rola. `RolledPart.dice` leva os dados personalizados na ordem com os comuns.
- Erros (`RangeError`): `Dice roll expected 2 values, got 1.`; `Die value 7 for request 0 (d6) is invalid: expected a whole number from 1 to 6.` (inteiro de 1 a `sides`); `Dice roll is already done: expected a roll that still asks for dice.`

## Peças e vantagem (`dice-advantage.ts`)

- `parseDiceParts(expressões)` → `ParsedDicePart[]` (`{ expression, terms }`): de 1 a `DICE_PARTS_MAX` (10) peças e até `maxDice` (1000) dados **somando as peças** (`600d6` + `400d6` passa, `+401d6` não). Erros (`DiceNotationError`, `part: null`): `Dice roll has 11 parts: expected 1 to 10.`, `Dice roll has 1001 dice: expected at most 1000.` Erro dentro de uma peça vira `Dice part 1 ('2d'): <mensagem da notação>`, com `part: 1` (índice a partir de 0) e a `position` original.
- `advantageBlockOf(expressões)` → `AdvantageBlock | null`: `'no-dice'` (nenhum termo de dado comum: só `4dF` não aceita vantagem), `'modified'` (o **primeiro** termo de dado já tem keep, drop, `!`, `r` ou sucesso), `'too-many-dice'` (mais um dado passaria de 1000); `null` = pode. Expressão ilegível lança o erro do `parseDiceParts` (o client lê a notação antes).
- `withAdvantage(expressões, 'advantage' | 'disadvantage')`: o primeiro termo de dado **comum** da rolagem (pula o personalizado: `4dF+1d20` → `4dF+2d20kh1`) (pula a peça sem dado) ganha um dado e mantém a quantidade de antes: `1d20+5` → `2d20kh1+5`, `3d6` → `4d6kh3`, `kl` na desvantagem. Só a peça mexida é reescrita, na forma canônica; as outras voltam como vieram. Composição bloqueada → `RangeError` "Cannot apply advantage to [\"1d6!\"]: blocked by 'modified'; …". O sinal do termo fica (um `-1d4` com vantagem vira `-2d4kh1`).

## Expressão da iniciativa (`initiative-expression.ts`)

A fórmula da mesa somada ao modificador do jogador numa expressão só, conferida igual no server (que rola) e no client (que mostra a prévia e recusa antes de enviar).

- `INITIATIVE_FORMULA_DEFAULT` (`'1d20'`), `INITIATIVE_FORMULA_MAX_LENGTH` (100), `INITIATIVE_MODIFIER_MAX_LENGTH` (100).
- `requireInitiativeFormula(texto)` → a fórmula aparada: legível pelo `parseDiceExpression`, sem dado da mesa (o termo `custom` rola símbolos, não total) e até 100 caracteres.
- `initiativeExpressionOf(fórmula, modificador)` → a expressão a rolar. Confere a fórmula primeiro (a recusa dela vem como da fórmula). Modificador vazio ou só espaço → a fórmula; começando por `+` ou `-` → colado (`2d6` + `-1` → `2d6-1`); senão com `+` (`1d20` + `5+1d6` → `1d20+5+1d6`). Os dois lados são aparados; o meio fica como foi escrito (não passa pelo `formatDiceExpression`). Fórmula de 100 + modificador de 100 passa do `maxLength` (200) da notação e é recusada por ele.
- Erros (`DiceNotationError`, `part: null`), com a `position` **dentro do texto recusado** (no modificador, para o client apontar): `Initiative formula has 101 characters: expected at most 100.` (posição 100; idem `modifier`); `Initiative formula '2d' is invalid: <mensagem da notação>` (a mensagem de dentro cita a posição na expressão inteira); `Initiative modifier '2+1dF' uses a table die: expected only numbered dice and numbers.` (posição do termo, 2).

## Formas e numeração (`dice-shapes.ts`)

- `dieShapeOf(tipo)` → `DieShape` `{ kind, reads, vertices, faces, vertexValues }`, o mesmo poliedro na física do server e na malha do client. Cada `DieFace` tem normal, âncora e `value`. Memoizado e **compartilhado**; o congelamento é raso (o objeto, cada face e o `vertexValues`; os arrays `vertices`/`faces` e os vetores não): não mute. Tipo sem modelo (`'d7'`) → `RangeError`. Vértices anti-horários vistos de fora; faces em ordem fixa (de cima para baixo, depois pelo ângulo em volta de y).
- `DIE_KINDS`, `isDieKind(texto)` (guarda de tipo), `DIE_UP` (`{ 0, 1, 0 }`) e `dot3(a, b)` — este exportado pelo `dice-shapes.ts` mas **fora** do `index.ts` (o renderer tem cópia, `dot` em `packages/dice-renderer/src/die-geometry.ts`).
- **Numeração como a do dado físico:** faces opostas somam N + 1 no d6 (7), d8 (9), d12 (13) e d20 (21). O **d10** é impresso de 0 a 9 com opostas somando 9 (0↔9, 1↔8…), como o `d100tens` (00↔90); a face "0" vale **10** no `value`. O d4 vale pela face de baixo (`reads: 'bottom'`), lida no canto de cima (`vertexValues`: cada canto leva o valor da face oposta). O d10 **não** segue N + 1 no `value` (o 10 é o "0" impresso, oposto ao 9): o spec confere a soma sobre o número impresso (`value % 10`).

## Repouso (`dice-rest.ts`)

- `Quaternion` `{ x, y, z, w }` (o de cannon-es e three), `IDENTITY_QUATERNION`. `unitQuaternion(q)`: norma 1 ± 0,001 (a deriva do integrador) e devolve renormalizado; fora → `RangeError`. `quaternionFromAxisAngle(eixo, graus)` (eixo não precisa ser unitário; nulo → `RangeError`), `rotateVector(q, v)`.
- `restingValueOf(tipo, orientação)` → `{ value, tiltDegrees }`: a face virada para cima (no d4, a de baixo) e a inclinação dela. Relançar o dado inclinado é decisão da física, não daqui.
- `percentileValue(dezenas, unidades)`: dezenas 0, 10 … 90 (o `d100tens`), unidades 0 a 9 (passe `d10 % 10`); 00 + 0 = 100. Fora → `RangeError` citando o valor.

## Trajeto (`dice-frames.ts`)

- `DicePose` `{ position, quaternion }` em unidades da caixa. `DICE_FRAMES_PER_SECOND` (30), `DICE_FRAME_MS` (1000/30), `DICE_POSE_STRIDE` (7 inteiros por pose), `DICE_POSITION_LIMIT` (±32), `DICE_POSITION_SCALE` (1000: milésimos), `DICE_QUATERNION_SCALE` (32767).
- `encodeDiceFrames(poses)` → inteiros (centro fora de ±32 ou quaternion fora da tolerância → `RangeError`); `decodeDiceFrames(inteiros)` → poses com o quaternion renormalizado (tamanho que não é múltiplo de 7 ou valor não inteiro → `RangeError`). **`[]` decodifica para `[]`**, mas o DTO exige ao menos uma pose e o `poseAt` lança "Dice poses are empty".
- `poseAt(poses, tMs, startMs, frameMs = DICE_FRAME_MS)`: `null` antes do início, a última pose depois do fim, e no meio lerp na posição + slerp pelo arco curto. É o playback do client (`dice-playback.ts`).

## Caixa da física (`dice-box.ts`)

`diceBoxOf(aspect)` → `{ halfWidth, halfDepth }` em unidades do dado (raio circunscrito 1): o lado curto mede sempre `DICE_BOX_SHORT_SIDE` (16) e o longo cresce com o aspecto (largura ÷ altura da janela de quem rolou), de `DICE_BOX_ASPECT_MIN` (0,5) a `DICE_BOX_ASPECT_MAX` (3); fora disso (ou `NaN`) → `RangeError` `Dice box aspect 0 is invalid: expected 0.5 to 3.` O server monta a caixa da física com ela e o client encaixa a mesma caixa na tela; detalhe em [`dice/fisica.md`](../dice/fisica.md).

## Dado personalizado (`custom-die.ts`, `custom-die-tally.ts`)

Faces próprias da mesa (Fate, Lork, Genesys) sobre as formas que já têm física: a pele muda, o poliedro e o `restingValueOf` não. Tipos puros (o DTO mora no contracts):

- `CustomDieSymbol { id, name, cancels }` — símbolo da lista da mesa; `cancels` aponta o par que ele anula 1 a 1. O par vale **nos dois sentidos**, mesmo declarado de um lado só.
- `CustomDieOption { symbols: { symbolId, count }[], value }` — símbolos com quantidade (o ×2 é `count: 2`) e valor numérico opcional (`null` = sem valor).
- `CustomDieFace { label, options }` — 0 opções = face vazia, 1 = simples, 2 = **mista** (quem rolou escolhe uma depois).
- `CustomDieDefinition { code, shape, faces }`, `shape` em `CUSTOM_DIE_SHAPES` (d4, d6, d8, d10, d12, d20; sem `d100tens`).
- `CUSTOM_DIE_LIMITS` `{ codeMaxLength: 8, labelMaxLength: 3, countMax: 9, valueMin: -99, valueMax: 99, symbolsMax: 30, diceMax: 50 }` — o contracts repete os números; `symbolsMax` e `diceMax` são tetos da mesa, conferidos fora daqui.

Validação (tudo `RangeError` com o valor e o esperado; devolvem a própria entrada):

- `customDieFaceCountOf(shape)` — o número de faces pelo `dieShapeOf`; forma fora da lista → `Custom die shape 'd100tens' is invalid: expected one of d4, …`.
- `requireCustomDie(dado, símbolos)` — código `[A-Za-z][A-Za-z0-9]{0,7}` (`Custom die code '8x' is invalid: expected a letter then up to 7 letters or digits.`); faces = forma (`Custom die L8 has 7 faces: expected 8 for d8.`); por face, citando o índice: rótulo até 3 caracteres (code points), até 2 opções, símbolo da lista (`uses unknown symbol 'zz': expected one of p, c, x.`), quantidade inteira 1–9, valor inteiro −99..99.
- `requireSymbolPairs(símbolos)` — o par aponta para outro id da lista; símbolo que se anula, par para id ausente e símbolo em **dois pares** (`Symbol 'b' is paired with 'a' and 'c': expected at most one pair per symbol.`) recusam.
- `symbolPartnersOf(símbolos)` → `Map` id → par, nos dois sentidos (lança o mesmo erro do símbolo em dois pares).

Contagem: `customDieTallyOf(rolados, símbolos, escolhas, status = 'open')` → `{ raw, net, value, pending }`.

- `rolados` = `{ face }[]`; `escolhas` = `(0 | 1 | null)[]`, **uma por dado** (tamanho diferente recusa). Escolha só em face mista: em face com 0 ou 1 opção → `Pick 0 for die 0 is invalid: its face has 1 option, expected null.`
- Face simples conta a única opção; vazia conta nada; mista sem escolha fica em `pending` e não conta. `status: 'closed'` (janela da escolha expirada) zera o `pending` e as mistas sem escolha não contam.
- `raw` soma os símbolos; `net` subtrai o par 1 a 1 (3 Sucesso + 1 Falha → `{ s: 2 }`; 2 × 2 → `{}`). As chaves seguem a **ordem da lista da mesa** e zeros ficam de fora. Símbolo da face fora da lista → `Custom die tally met unknown symbol 'zz': …`.
- `value` soma os valores das opções que contam (Fate `+ + − +` → 2); somar ao total dos dados comuns fica com quem rola, não aqui.
- Pura: não muta os argumentos e a mesma entrada dá o mesmo resultado.
