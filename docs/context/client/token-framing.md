# Enquadramento da borda redonda no client

O `framing` (`{ x, y, zoom } | null`, contrato em [`../contracts/enquadramento.md`](../contracts/enquadramento.md)) diz qual parte da imagem aparece no disco da borda redonda: o ponto `(x, y)` da imagem (fração da largura e da altura) fica no centro do token, e `zoom` (0,84–3) multiplica o "cover" de sempre (no 0,84 o disco encosta no lado curto da imagem: o menor zoom que ainda o cobre). `null` desenha exatamente como antes (centrado, zoom 1). A borda quadrada guarda o `framing` sem usá-lo (contain, a imagem inteira).

## A conta (`src/lib/token-framing.ts`, puro)

- `framedArtBox(frame, imagem, token, framing)` — a caixa da imagem no retângulo do token, em px. `square`: contain, `framing` ignorado. `round`: cover × `zoom`, feito num quadrado e esticado com o token (como o `artBox`), com `(x, y)` no centro. O `artBox` do renderer só delega a ela com `null`.
- O `framing` é **preso** antes de qualquer conta (`heldFraming`): `zoom` na faixa do contrato, `x`/`y` até a imagem cobrir o disco (raio `ROUND_RADIUS_SHARE` = 0,42 do lado, do game-core). Retrato 300×420 com zoom 1: `y` mínimo 0,3.
- `cropAreaOfFraming(framing, imagem)` / `framingOfCropArea(área, imagem)` — a área do react-easy-crop (em % da imagem, canto superior esquerdo) ↔ `framing`. O círculo do diálogo **é** o disco: a área é o quadrado do disco, 0,84 do lado do "cover" (centrado em 300×420: `{ x: 8, y: 20, width: 84, height: 60 }`). Ida e volta com erro < 1e-6; área fora da imagem ou fora da faixa de zoom volta presa.
- `faceStyleOf(framing, imagem)` — `left/top/width/height` em % para a miniatura, que mostra o **disco** inteiro (a imagem fica 1/0,84 da miniatura no zoom 1).
- `sameFraming(a, b)` (por valor) e `shownFramingOf(token)` (`null` enquanto aparece a imagem de uma fase da barra: é outra imagem, centrada).

## Onde é usada

- Tabuleiro: `TokenArtView.framing` (`token-view.ts`, pelo `shownFramingOf`; o fantasma do token salvo em `spawn-ghost.ts` leva o do corpo salvo). `artPlacement` (`token-art.ts`) usa o `framedArtBox`; o espelho (`flipX`/`flipY`) é em volta do **centro do token**, então o rosto escolhido não sai do disco. O `PixiTokenArt` não mudou: a matriz do `fill` da elipse vem do `artPlacement` (sem máscara, ver `performance.md`, regra 16). `token-redraw.ts` redesenha o corpo quando o `framing` muda (`sameFraming`).
- Reducer (`board-reducer.ts`): `tokensRestyled` aplica o `framing` do estilo (ausente mantém, `null` limpa; sozinho não tira a forma ativa); `tokenFormChanged` troca o `framing` junto com a imagem.
- Miniaturas: `TokenFace` ganha `framing` (opcional). Redonda com `framing`: um `span` `rounded-full overflow-hidden` com a `img` absoluta pelo `faceStyleOf`, aplicado depois do `load` (antes, `object-cover`, porque o tamanho da imagem ainda não é conhecido). Sem `framing` ou quadrada: o `object-cover` de sempre. Passam o valor: `TokenAvatar` (dock, listas; `shownFramingOf`), `FormCard`, o chat (`ChatTokenFace` com `framing`, comparado por valor no `keptFace`) e o "falar como" (`SpeakAsFace`).

## O diálogo (`src/features/tokens/token-framing-dialog.tsx`)

- `TokenFramingDialog({ imageUrl, framing, online, onApply, onCancel, CropArea? })`: "Enquadrar na borda redonda", a imagem por URL sob o círculo (`CropArea` com `shape: 'round'`, aspecto 1, por `lazy`), o `CropZoomField`, "Centralizar", "Cancelar" e "Aplicar borda redonda". Textos em `FRAMING_TEXT` (`token-messages.ts`, com o `adjust` "Ajustar enquadramento…").
- Abre no `framing` atual: o zoom dele no slider e `initialAreaOf = cropAreaOfFraming(framing, tamanho)`; `null` → centralizado, 1×. Ao carregar, a área do diálogo já é essa (aplicar sem mexer devolve o mesmo `framing`). "Aplicar" → `onApply(framingOfCropArea(área, tamanho))`; "Centralizar" → zoom 1, posição `{ 0, 0 }`, área centrada; "Cancelar"/Esc → `onCancel`.
- O zoom do slider **é** o `zoom` do `framing` (`FRAMING_ZOOM_RANGE` = 0,84–3, passado ao `CropZoomField` como `range`, à `CropArea` como `zoomRange` e ao `zoomCropByKey`; "Centralizar" e o `null` abrem em 1×): o `zoomScale` é `1 / (2 × ROUND_RADIUS_SHARE)` ≈ 1,19, porque o zoom 1 do `react-easy-crop` (círculo no lado curto) é o `zoom` 0,84 aqui — sem a escala, o começo do slider seria um trecho morto.
- Carregando: "Carregando a imagem…" (`role=status`) sobre a área, slider, `+`/`-`, "Centralizar" e "Aplicar" desabilitados. Falhou: "Não deu para abrir a imagem do token." (`role=alert`) no lugar da área e "Tentar de novo" remonta a área (`key`). `online: false`: "Sem conexão com a mesa. Reconectando…" (`role=status`) e "Aplicar" desabilitado; "Cancelar" segue.

## Onde abre

- Menu do token, em "Aparência ▸" (`token-look-items.tsx`): num token **sozinho** (fora da seleção, ou ela só ele) com imagem e borda quadrada, "Borda redonda" não envia nada e chama `onFrameRound(tokenId)`; com a redonda, "Ajustar enquadramento…" logo abaixo faz o mesmo; desmarcar manda `{ frame: 'square' }` direto. Numa seleção de vários, "Borda redonda" alterna direto (centralizado, cada imagem pediria seu recorte) e não há "Ajustar". Sem imagem, o item segue desabilitado.
- `RoomTokenFramingDialog({ board, presence, interaction, tokenId, onClose })` (`room-token-dialog.tsx`, montado pela `play-room-page` com o `framingTokenId`): o diálogo sobre o token confirmado (`assetUrlOf(imageAssetId)`, o `framing` dele, `online` = presença `live`); some se o token sair ou perder a imagem. "Aplicar" fecha e manda `restyleTokens([id], { frame: 'round', framing })` pelo `interaction.command` (recusa na linha de status); "Cancelar" não manda nada (a borda fica quadrada).
- Aba Formas do "Editar token": ver [`token-dialog.md`](token-dialog.md) (o recorte vai no rascunho e sai no "Salvar"). O `FormImageField` mostra o disco com o `framing` da forma.
- A prévia do "Editar token" (`TokenPreview`, prop `framing?` até o `TokenFace`) e a base da primeira "Nova forma" usam `lookFramingOf(imagemDoBásico, token)` (`forms-form-state.ts`): o `framing` do token só enquanto o "Básico" mostra a mesma imagem; trocada no rascunho, centrada.

## Armadilhas

- O jsdom arredonda o `%` do `style` (`-80.9524%`): o spec compara o número com `toBeCloseTo`, não a string.
- O `span` do `TokenFace` com `framing` é `block`, nunca `inline-block`: em linha, a folga da linha de texto embaixo dele estica o anel do `TokenAvatar` (32×39 em vez de 32×32, oval), e só em quem tem enquadramento. O jsdom não calcula layout: o spec prende a classe; a medida só aparece num navegador.
- `-1 * 0` é `-0` e o `toEqual` distingue: o espelho do deslocamento é `0 - offset`.
- O `react-easy-crop` mede a área uma vez (`getBoundingClientRect`, ao carregar a imagem): dentro do diálogo ainda no `zoom-in-95` o círculo saía 95% da imagem desenhada, parava antes das bordas e salvava outro ponto. A `CropArea` só monta o `Cropper` depois que as animações em volta dela terminam (`whenAnimationsAroundSettle`, `src/lib/animations-around.ts`; sem `getAnimations`, como no jsdom, monta na hora). Vale para todo recorte (foto, capa, banner).
- Token ligado: o `framing` vai ao personagem e chega só pelo `character:changed`; o `resolveLinkedTokens` (`src/lib/linked-tokens.ts`) precisa copiá-lo junto da imagem e da borda (`SHARED_FIELDS`), senão o tabuleiro fica com o enquadramento do snapshot até entrar de novo na mesa.
