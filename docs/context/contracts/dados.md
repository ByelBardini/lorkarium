# Contracts — dados (`dice/`)

Índice: [`contracts.md`](../contracts.md). A regra (notação, ondas, formas, trajeto) mora no game-core: [`game-core/dados.md`](../game-core/dados.md). O contracts só depende de `zod`, então os limites e os nomes que vêm do game-core são **repetidos** aqui (mudou lá, muda aqui).

| Aqui (`dice.dto.ts`)                                                       | No game-core                                                                                              | Spec que prende                                               |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `DICE_ASPECT_MIN`/`MAX`                                                    | `DICE_BOX_ASPECT_MIN`/`MAX` (`dice-box.ts`)                                                               | nenhum                                                        |
| `POSE_STRIDE`, `POSITION_INTEGER_MAX`, `QUATERNION_INTEGER_MAX` (privadas) | `DICE_POSE_STRIDE`, `DICE_POSITION_LIMIT` × `DICE_POSITION_SCALE`, `DICE_QUATERNION_SCALE`                | literais dos dois lados (`dice-frames.spec`, `dice.dto.spec`) |
| `rolledDieDto.sides` 2..1000 (literal)                                     | `DICE_LIMITS.minSides`/`maxSides`                                                                         | nenhum                                                        |
| `dieKindDto`                                                               | `DIE_KINDS`                                                                                               | nenhum                                                        |
| `CUSTOM_DICE_MAX` e os `CUSTOM_DIE_*` (`custom-die.dto.ts`)                | `CUSTOM_DIE_LIMITS` (`custom-die.ts`): 50 dados, 30 símbolos, rótulo 3, quantidade 9, valor ±99, código 8 | literais no `custom-die.dto.spec`                             |

## Limites

- `DICE_ROLL_PARTS_MAX` (10) — peças por rolagem (o teto do `parseDiceParts`).
- `DICE_EXPRESSION_MAX_LENGTH` (200) — o `DICE_LIMITS.maxLength` do game-core.
- `DICE_ROLL_LABEL_MAX_LENGTH` (40) — o mesmo teto do nome de uma rolagem salva.
- `DICE_ASPECT_MIN` / `DICE_ASPECT_MAX` (0,5 / 3) — largura ÷ altura da caixa da física (a janela de quem rolou).
- `DICE_THROW_MODELS_MAX` (20) — modelos 3D por rolagem (o d100 conta 2).

## Comando e ack

- `DICE_EVENTS` = `{ roll: 'dice:roll', rolled: 'dice:rolled', rolledSecretly: 'dice:rolledSecretly', choose: 'dice:choose', chosen: 'dice:chosen' }`.
- `diceVisibilityDto` — `'public' | 'masters'`.
- `diceRollLabelDto` — texto aparado até 40; vazio/só espaço → `null`; aceita `null`.
- `diceRollPartDto` `{ label, expression }` — `expression` aparada, 1 a 200. A notação **não** é lida aqui: o server lê pelo game-core e recusa com `INVALID_DICE_EXPRESSION`.
- `diceRollCommandDto` `{ actionId, campaignId, label, parts (1..10), visibility, aspect (0,5..3) }`, estrito (`userId` forjado é recusado: quem rola vem da conexão, §7.3). Sem `sceneId`: a rolagem é da mesa, não do grid. Tipos `DiceRollCommandDto` (saída) e `DiceRollCommandInput` (entrada).
- `diceRollAckDto` — `{ ok: true, rollId, parts (1..10, `rolledPartDto`), total, settlesInMs, customDice?, customSymbols?, choice? }` | `realtimeAckFailureDto`, união por `ok`; os três opcionais e a checagem dos índices `custom` são os do `diceRolledDto` (quem rolou lê as faces sem esperar o evento). O resultado volta só a quem rolou (a secreta inclusa: ele a vê de todo jeito); é o que o `dice.roll` da ficha devolve.

## Eventos

- `dieKindDto` — `'d4' | 'd6' | 'd8' | 'd10' | 'd100tens' | 'd12' | 'd20'` (o `DIE_KINDS` do game-core; o d100 é um `d100tens` + um `d10`).
- `diceThrowModelDto` `{ kind, startMs, settleMs, frames }` — tempos (≥ 0, não inteiros) contados do início da rolagem; `settleMs ≥ startMs`. `frames`: inteiros, 7 por pose (`x, y, z` em milésimos até ±32000; `qx, qy, qz, qw` × 32767 até ±32767), ao menos uma pose — o formato do `encodeDiceFrames`. Recusa: "dice frames have 13 integers; expected a multiple of 7, at least 7" ou "dice frame integer 6 is 32768; expected −32767 to 32767".
- `diceThrowDto` `{ aspect, frameMs (> 0; 1000/30), models (1..20) }` — o trajeto gravado. No evento é `null` quando nenhum dado tem modelo (só d7, d2…).
- `diceAppearanceDto` `{ color (memberColorDto), textureId (uuid | null), numberColor (diceNumberColorDto | null) }` — `numberColor` normalizado para `#rrggbb` minúsculo (o `diceNumberColorDto` de `account/dice-texture.dto.ts`).
- `dieStatusDto` — `'kept' | 'dropped' | 'exploded' | 'rerolled'` (o `DieStatus` do `dice-roll.ts`).
- `rolledDieDto` `{ sides (2..1000), value (1..sides), status, success?, model?, custom? }` — `model` é `number[]` de 1 ou 2 índices em `throw.models` (o d100 aponta para os dois: dezenas, depois unidades); ausente no dado sem modelo. `custom` `{ die, face }` só no dado personalizado: `die` é o índice em `customDice`, `face` a face que caiu (0-based; `value` = `face + 1`). Recusa "die value 7 is invalid; expected 1 to 6".
- `customDieTallyDto` `{ raw, net, value, pending }` — `raw`/`net` são mapas `symbolId (uuid) → inteiro ≥ 0` (bruto e depois de o par anular 1 a 1, zeros de fora), `value` a soma das opções contadas (pode ser negativa: o − do Fate), `pending` as mistas sem escolha. O `CustomDieTally` do `customDieTallyOf`.
- `rolledPartDto` `{ label, expression, total, dice, tally? }` — `tally` só na peça com dado personalizado.
- `rolledCustomDieDto` `{ code, name, shape, faces }` — a cópia do dado como foi rolado (sem `id` nem `planLocked`): editar o dado depois não reescreve o histórico.
- `diceRollChoiceDto` `{ pending: true, closesAt }` — há mista esperando até `closesAt` (depois ela não conta).
- `diceRolledDto` `{ campaignId, rollId, rollerId, visibility, label, parts (1..10), total, appearance, throw | null, settlesInMs, at, customDice?, customSymbols?, choice? }` — `dice:rolled`, sem `version` (nada é gravado). Todo índice de `model` precisa existir em `throw.models` ("die model 1 is invalid; expected an index below 1 throw models"); com `throw: null`, nenhum dado tem `model`. `customDice` (0..10 `rolledCustomDieDto`), `customSymbols` (`customDieSymbolDto[]`, só os usados) e `choice` (`diceRollChoiceDto | null`) são **opcionais**: ausentes = rolagem sem dado personalizado / nada esperando (o server e o client de antes dos dados personalizados seguem válidos). Todo `custom.die` precisa existir em `customDice` ("custom die 2 is invalid; expected an index below 1 custom dice") e `custom.face` nas faces da cópia ("custom die 0 face 6 is invalid; expected an index below 6 faces").
- `diceRolledSecretlyDto` `{ campaignId, rollId, rollerId, settlesInMs, at }` — `dice:rolledSecretly`, o aviso a quem não vê a rolagem "Só o mestre" (`visibility: 'masters'`): sem total, rótulo, peças nem trajeto (a pose final revelaria a face).
- `DiceClientEvents` (`'dice:roll'` com ack `DiceRollAckDto`, `'dice:choose'` com ack `DiceChooseAckDto`) e `DiceServerEvents` (`'dice:rolled'`, `'dice:rolledSecretly'`, `'dice:chosen'`) — entram no `TableClientEvents` / `TableServerEvents` de `board/board.dto.ts`.

## Escolha da face mista (`dice-choice.dto.ts`)

Quem rolou ou o mestre escolhe, uma vez, todas as mistas de uma rolagem num comando; cobrir toda mista e não apontar face simples é do server.

- `DICE_CHOICE_PICKS_MAX` (100) e `DICE_CHOICE_ERROR_CODES` = `{ expired: 'ROLL_CHOICE_EXPIRED', alreadyChosen: 'ROLL_ALREADY_CHOSEN' }` (com `FORBIDDEN` e `INVALID_BODY`, as recusas da escolha; voltam no `realtimeAckFailureDto`).
- `diceChoicePickDto` `{ part (0..9), die (≥ 0, na ordem de `rolledPartDto.dice`), option (0 | 1) }`; `diceChoicePicksDto` 1..100, sem repetir o dado ("pick of part 0 die 1 repeats; expected one pick per die").
- `diceChooseCommandDto` `{ actionId, campaignId, rollId, picks }`, estrito (`userId` forjado é recusado, §7.3).
- `diceChoicePartsDto` — `{ tally: customDieTallyDto | null }[]` (1..10), uma por peça na ordem da rolagem, `null` na peça sem dado personalizado.
- `diceChooseAckDto` — `{ ok: true, parts }` | `realtimeAckFailureDto`.
- `diceChosenDto` `{ campaignId, rollId, chooserId, picks, parts, at }` — `dice:chosen`, ao mesmo público do `dice:rolled` da rolagem.
- Spec: `packages/contracts/test/dice/dice-choice.dto.spec.ts`.

## Rolagens salvas (`saved-roll.dto.ts`)

Rotas e erros em [`dice/salvas.md`](../dice/salvas.md).

- `SAVED_ROLL_NAME_MAX_LENGTH` (40, o `DICE_ROLL_LABEL_MAX_LENGTH`) e `SAVED_ROLLS_MAX` (50 por membro da mesa).
- `savedRollNameKey(nome)` — apara, tira acento (NFD) e caixa: a identidade do nome (o índice único do server e a checagem do client usam a mesma).
- `savedRollNameDto` (aparado, 1 a 40) e `savedRollPartsDto` (1 a 10 `diceRollPartDto`).
- `savedRollFolderDto` `{ id, name, parentId }` (`null` = raiz), `savedRollFoldersResponseDto` `{ folders }`, `createSavedRollFolderRequestDto` `{ name, parentId? }`, `updateSavedRollFolderRequestDto` `{ name?, parentId? }` (estrito; `{}` → "changes is empty; expected at least one of name, parentId"), `savedRollFolderParamsDto`, `SAVED_ROLL_FOLDERS_MAX` (50, subpastas incluídas), `SAVED_ROLL_FOLDER_DEPTH_MAX` (5 níveis). `folderId` (uuid ou `null`) entra opcional no `create` e no `update`; `null` tira a rolagem da pasta.
- `savedRollDto` `{ id, name, folderId, parts, planLocked }` (`planLocked` obrigatório: a salva passou do teto `savedRolls` do plano do dono da mesa, pela ordem de criação entre as do membro, e nome e peças estão só leitura; também viaja no `sheetFrameSavedRollsDto` do `dice.saved.list` da ponte da ficha) e `savedRollsResponseDto` `{ savedRolls }` (resposta do `GET`). A resposta é **frouxa**: `name` e as peças são strings soltas (sem 1..10 peças, sem 40/200, sem aparar); os limites só valem na entrada.
- `createSavedRollRequestDto` `{ name, parts }` e `updateSavedRollRequestDto` `{ name?, parts? }` (ao menos uma chave: "changes is empty; expected at least one of name, parts"), estritos (`campaignId` no corpo é recusado: a mesa vem da URL).
- `savedRollParamsDto` `{ campaignId, savedRollId }`.

Specs: `packages/contracts/test/dice/dice.dto.spec.ts` e `saved-roll.dto.spec.ts`.

## Dados personalizados (`custom-die.dto.ts`)

O catálogo da mesa (símbolos e dados sobre as formas d4–d20) por REST em `/api/campaigns/:campaignId/custom-dice`. A regra (faces = número da forma, par válido, contagem líquida) é do game-core; aqui só a forma do que atravessa a rede.

- Limites: `CUSTOM_DICE_MAX` (50, o teto técnico = grade do Amigo do Dono), `CUSTOM_DIE_SYMBOLS_MAX` (30), `CUSTOM_DIE_SYMBOL_NAME_MAX_LENGTH` (24), `CUSTOM_DIE_NAME_MAX_LENGTH` (32), `CUSTOM_DIE_LABEL_MAX_LENGTH` (3), `CUSTOM_DIE_OPTIONS_MAX` (2), `CUSTOM_DIE_SYMBOL_COUNT_MAX` (9), `CUSTOM_DIE_VALUE_MIN`/`MAX` (−99/99).
- `CUSTOM_DIE_SHAPES` / `customDieShapeDto` — `'d4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20'` (sem d100).
- `customDieCodeDto` — `^[A-Za-z][A-Za-z0-9]{0,7}$`; recusa "die code "8x": expected a letter then up to 7 letters or digits". Único sem caixa na mesa (server) e fixo depois de criar.
- `customDieSymbolDto` `{ id, name (aparado 1–24), color (memberColorDto), cancels (uuid | null) }` — o par anula 1 a 1 nos dois sentidos.
- `customDieOptionDto` `{ symbols: { symbolId, count 1..9 }[] (até 30), value (inteiro −99..99 | null) }`; `customDieFaceDto` `{ label (aparado 0–3), imageAssetId (uuid | null, asset `die_face`), options (0..2; 2 = mista), hidesCount? (boolean; `true`tira a marca`×N`da face, o rótulo diz o quanto vale; ausente = mostra, como as faces gravadas antes dele: sem migração no`jsonb`) }`.
- `customDieDto` `{ id, code, name (aparado 1–32), shape, faces, planLocked }` — `planLocked`: passou do `maxCustomDice` do dono, só leitura e rolável. `faces` vai até `CUSTOM_DIE_FACES_MAX` (20, o d20); o número exato por forma é recusado no server.
- `customDiceCatalogDto` `{ symbols (≤ 30), dice (≤ 50) }` — a resposta do `GET` e o corpo do evento.
- Pedidos estritos (a mesa vem da rota, `campaignId` no corpo é recusado): `createCustomDieRequestDto` `{ code, name, shape, faces }`; `updateCustomDieRequestDto` `{ name?, faces? }` (sem `code` nem `shape`; `{}` → "changes is empty; expected at least one of name, faces"); `createCustomDieSymbolRequestDto` e `updateCustomDieSymbolRequestDto` `{ name, color, cancels }` (o símbolo é trocado inteiro). Params: `customDieParamsDto` `{ campaignId, customDieId }`, `customDieSymbolParamsDto` `{ campaignId, symbolId }`.
- `CUSTOM_DICE_EVENTS` = `{ changed: 'customDice:changed' }`; `customDiceChangedDto` `{ campaignId, catalog, at }` (a lista inteira a cada gravação); `CustomDiceServerEvents` para os genéricos do Socket.IO.
- Spec: `packages/contracts/test/dice/custom-die.dto.spec.ts`.
