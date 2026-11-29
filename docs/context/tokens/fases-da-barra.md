# Tokens — fases da barra principal

A arte do token muda pela % da 1ª barra (posição 0): cada fase é "até X%" → uma imagem, para fases de chefe. O token tem a sua lista, que vale sem forma ativa **e na forma base** (a 1ª; o `phases` da base fica vazio e não é usado); cada outra forma pode ter a dela; lista vazia = a arte de sempre. Hub: [`../tokens.md`](../tokens.md); regra em [`../game-core/barra.md`](../game-core/barra.md) (`barPhaseImageOf`, `phaseListOf`); DTOs em [`../contracts/formas.md`](../contracts/formas.md) (`token-bar-phase.dto.ts`).

## Banco (`tokens.po.ts`, migração `0131_token_bar_phases`)

- `token_bar_phases`: `id`, **um dono** (`CHECK token_bar_phases_one_holder`, `num_nonnulls` = 1): `token_id` (→ `tokens`, cascade; o token solto), `character_id` (→ `characters`, cascade; os tokens ligados, em todo grid) ou `form_id` (→ `token_forms`, cascade; enquanto a forma é mostrada), `up_to` (`smallint`, `CHECK token_bar_phases_up_to_percent` 0–100), `image_asset_id` (→ `assets`, **set null**: perder o asset devolve a arte de sempre). Único (dono, `up_to`) para os três donos; índice parcial `token_bar_phases_image_idx` na imagem (o `SET NULL` de apagar asset não varre a tabela). Sem `position`: a lista sai do limiar mais alto ao mais baixo. Está na lista do `asset-references.dao.ts` (a varredura não apaga a imagem de uma fase).
- `BarPhasePo` = `{ upTo, imageAssetId }`; `FormPhasesPo` = `{ phases }`; `FormRowPo` é a linha de `token_forms` sem dono (o que se insere); `CharacterFormPo`/`TokenFormPo`/`TokenFormInputPo` levam `phases`.

## DAO (`token-bar-phases.dao.ts`)

- `phasesJsonSql(coluna, externo)` — a subconsulta `json_agg` (`order by up_to desc`, `[]` sem nada). `PHASES_OF_TOKEN` (no `hangingOf` do `TokensDao`, junto dos controladores e formas) e `PHASES_OF_CHARACTER` (no `wornWhere` do `CharactersDao`); as formas levam `'phases'` dentro do `FORMS_OF_TOKEN`/`FORMS_OF_CHARACTER`. Ler token com fases custa as mesmas consultas.
- `TokenBarPhasesDao.replace([{ holder, phases }])` (apaga as listas dos donos citados e insere as novas), `copyBy(mapa)` (as do token e, pela posição, as das formas copiadas; roda depois do `TokenFormsDao.copyBy`). `phaseRowsOf(listas)` monta as linhas.
- `TokenRow.barPhases` (o ligado recebe as do personagem no `composedTokenRow`), `CharacterRow.barPhases`. `NewTokenRow.barPhases?` e as fases das formas entram no `writeBatch` do colar (mesmo `WITH`, o colar segue em 2 comandos). `TokenUpdatePo.barPhases?` (ausente mantém). `TokenFormsDao.replace` e `CharactersDao.replaceForms` regravam as fases de cada forma (o apagar da forma leva as fases por cascade); `formRowOnly` tira as `phases` da linha antes do insert. `CharactersDao.replaceBarPhases(personagem, fases)`; o `updateLinkedToken` grava as do ligado no personagem (`splitUpdate` → `shared.barPhases`).
- `copyScene` (Duplicar) copia as fases do token e das formas.

## Regra, plano e redação

- `tokenPhaseImageOf(row)` (`token-phase-images.ts`): a barra da **posição 0** contra `phaseListOf` (forma mostrada ou o token) pelo `barPhaseImageOf` do game-core. `PhaseSource` é estrutural (serve ao `TokenRow` e ao `CharacterRow` com um token).
- Mapper: `toTokenDto` manda `barPhases` só a `privileged` (`[]` aos outros) e `phaseImageAssetId` a **todos**; `toTokenFormsDto` leva `phases` de cada forma; `toBarPhaseDto`/`toBarPhasesPo` (o comando sai ordenado do maior limiar ao menor). `toTokenUpdatePo` só leva `barPhases` quando vem; `newTokenRowOf` leva as do colar e do criar. `lookAssetIdsOf` inclui as imagens das fases do token e das formas: imagem de outra mesa → `ASSET_NOT_FOUND` antes de gravar.
- Plano (`TokenPlanBo`): recurso `tokenBarPhases` **por lista** (a do token e a de cada forma pelo id); cresce além do teto → `PLAN_LIMIT` (`room`); o que a lista já tem fica e apagar sempre passa (sem `readOnly`). `tokenPlanHoldOf`/`tokenPlanSentOf` contam `barPhases` e `formPhases`. O teto é o maior entre a mesa e **quem edita** (`barPhaseLimitsOf`): `tokenPhasePlanOf(daos, cena, editor, enviados)` (`token-phase-plan.ts`) só lê o plano do editor (`accountPlans.findPlan`, o `UsersDao.findPlan` sem trava, no `tx`) quando alguma lista passa do teto da mesa; a recusa então leva `holder: 'account'`. Usado no `token:create`, `token:update` e `token:createMany`.

## A imagem acompanha a barra

- Token solto: `token:adjustBar` e `token:update` já mandam o `token:updated` inteiro, com `phaseImageAssetId` por público.
- Troca de forma, restyle e redimensionar (que zeram ou trocam a forma mostrada): `token:phaseImagesChanged` `{ changes: [{ tokenId, phaseImageAssetId }] }` depois do evento da escrita, **na mesma versão** (`publishPhaseImages`, cortado pelo véu com `entriesSeenBy('changes')`; quem não vê o escondido não recebe). `setForm` calcula pelo `showing(row, form.id)`; `restyleMany`/`resizeMany` relêem os tokens no `tx` só quando algum tem fases (`phaseImagesAfter`, `holdsPhases`). Nada muda → sem evento.
- Token ligado: as barras são do personagem e a forma mostrada é de cada grid. O `characterDto.tokenPhaseImages` (`[{ tokenId, activeFormId, phaseImageAssetId }]`) leva a imagem de **cada token ligado, em todo grid**: o `CharactersDao.rowsWhere` lê `linkedTokens` (`{ tokenId, activeFormId, hidden }`) numa consulta a mais **só** quando o personagem tem fases; `others` não recebe token escondido. Assim todo `character:changed` (barra do ligado, ficha, `sheet:spendBars`, manifesto) e o `character:sync` já levam a imagem certa, sem evento de grid.

## Ligar, desligar e exportação

- Ligar um token solto a personagem **sem** fases dá as do token ao personagem (`TokenLinkService.linkIn`, `replaceBarPhases`); personagem com fases fica com as dele. As formas juntadas pelo `mergedFormsOf` levam as fases. `adopt` apaga as fases próprias do token (`dropOwnState`); `release` copia as do personagem para o token e as das formas copiadas (`formRowOnly` + `formPhasesOf`).
- "Baixar meus dados" não leva as fases, como não leva as formas (só cartão e valores das barras do personagem).

## Testes

- Unit: `token-plan.bo.spec.ts` (fases por lista, Apoiador na mesa Grátis com `holder: 'account'`, excedente), `tokens.service-phases.spec.ts` (redação, mantém sem a lista, `ASSET_NOT_FOUND`, Grátis, Apoiador, não lê o plano à toa, criar), `token-phase-images.spec.ts`. Fakes: `AccountPlansFake` (no `TokenTransactionRunnerFake`, `plans` e `reads`), `BoardPublisherFake.phaseImageChanges`, `CharacterTableFake.assets`.
- Integração `token-bar-phases-dao.spec.ts`: ordem do limiar, mesma contagem de consultas, colar em 2 comandos, `update` com e sem a lista, formas regravadas, `copyScene`, cascade, asset apagado (`imageAssetId: null`), os `CHECK`s (101, dois donos), limiar repetido (único), índice da imagem (`foreign-key-indexes.spec.ts`), Quelm, personagem.
- Integração: `token-bar-phases.spec.ts` (Bia × Caio, evento, Quelm, Grátis, `[]` limpa, `userId` forjado), `token-phase-events.spec.ts` (barra, Lobo com fases, de volta à base (as do token), Corvo sem, restyle, mesma fase sem evento, escondido, Quelm, ligado no `character:changed`), `character-bar-phases.spec.ts` (Salão e Estrada, Caio sem limiares, desligar, ligar).
