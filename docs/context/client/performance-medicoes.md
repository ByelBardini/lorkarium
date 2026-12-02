# Client · medições de desempenho do tabuleiro

Detalhe de [`performance.md`](performance.md): os números das regras, antes e depois.

## Medições (`mean` em ms, mediana de 3, mesma máquina)

"Sem memória" é o tabuleiro sem nenhuma das regras acima; "atual", com todas ("olho anda uma casa" atual: uma rodada). O painel (p95 do quadro) ainda não tem número: medir à mão com `?perf=1`.

| Caso                        | Sem memória | Atual  | Orçamento | Regras que seguram |
| --------------------------- | ----------- | ------ | --------- | ------------------ |
| build frio                  | 325         | 41     | —         | 7, 8               |
| só a régua                  | 83          | 0,50   | ≤ 2       | 1, 4               |
| arraste remoto (não olho)   | 313         | 0,53   | ≤ 4       | 1, 2, 3, 4         |
| olho anda uma casa          | 320         | 7,5    | ≤ 8       | 3, 4, 7, 8         |
| `sightArea` alcance 12      | 0,27        | 0,24   | —         | 7                  |
| `sightArea` infinito        | 14,6        | 2,1    | —         | 7                  |
| `lineOfSight` pela masmorra | 0,08        | 0,0004 | —         | 7                  |

Com as 30 auras na cena de estresse (2026-10-25, mediana de 3, outras sessões rodando testes na mesma máquina): só a régua 0,43, arraste remoto 0,45, olho anda uma casa 8,1 (mesma faixa de antes sob carga; sem aura, nas mesmas condições, 6,7 a 8,7), build frio 36,7. "A aura de um token muda" custa 7,6: como todo restyle, o `tokens` novo refaz o filtro de visão (regra 3, chave por identidade); a vista em si só compara a `auraKeyOf` de quem mudou. Antes da cena ter auras: só a régua 0,41 e arraste remoto 0,42.

Ícone de condição por textura (2026-11-26, uma rodada antes/depois, outras sessões rodando na mesma máquina): o `buildBoardView` não muda (o ícone só vira url no renderer e no `imageUrlsOf`); antes/depois só a régua 0,23/0,24, arraste remoto 0,24/0,26, olho anda uma casa 3,9/4,5, build frio 27,0/26,2 ms. O server (dados) e o game-core, que não mudaram, oscilaram igual (+5 a 15%): ruído de carga, sem regressão. No renderer, o glifo passa de um `Graphics` por SVG e cor a um `Sprite` tingido de uma textura por ícone.

A imagem de condição (regra 9) fica fora da tabela: a cena de estresse não tem condição com imagem, e o custo na vista é um `assetUrlOf` por condição no `conditionsOf`, dentro da oscilação do bench.

Dados 3D (fase 17, 2026-10-25, uma rodada antes e depois, outras sessões rodando na mesma máquina): antes só a régua 0,68, arraste remoto 0,68, olho anda uma casa 9,8, aura muda 12,1, build frio 49,4; depois 0,37, 0,43, 9,4, 7,3, 36,7. O overlay não entra no caminho do tabuleiro (a diferença é oscilação da máquina, para baixo); a sala parada continua sem quadro dos dados.

No renderer (contado pelo probe, não pelo bench): 1 token mudando entre 300 redesenha 1 (antes, 300 a cada desenho); pan sem zoom redesenha 0 sobreposições (antes, todas a cada tique da roda e a cada quadro de W A S D); uma rajada de eventos no mesmo quadro é 1 desenho.

Chat (retomada em 2026-10-28, uma rodada antes/depois, sob carga de testes): régua 0,80/0,83 ms, arraste remoto 0,63/0,77 ms, olho anda uma casa 12,02/9,48 ms, aura muda 10,68/9,49 ms, build frio 58,77/54,23 ms. Os caminhos locais seguem dentro do orçamento; o olho excede 8 ms nas duas medições sob carga, portanto esta rodada não confirma esse orçamento. O balão não altera `buildBoardView`; sua ociosidade é provada por `pixi-speech-layer.spec.ts`.

Sem bloqueador (2026-11-04, tokens que bloqueiam a visão, mediana de 3, nada mais rodando; "antes" é a mediana de 3 antes de todo o trabalho, na mesma máquina): só a régua 0,249 (antes 0,266), arraste remoto 0,278 (0,292), olho anda uma casa 4,39 (4,56), aura muda 4,29 (4,38), build frio 27,3 (28,0), `sightArea` alcance 12 0,153 (0,164), `sightArea` infinito 1,40 (1,54), `lineOfSight` 0,0002 (0,0002). Lado a lado com a `main`, 5 rodadas alternadas: régua −11%, arraste −9%, aura −7%, olho −11%, frio −9% (nos mínimos: +0,4%, −1,4%, −1,5%, −6,4%, −0,2%): o recurso não custa nada a quem não o usa (regra 12).

Com 50 bloqueadores de 48 vértices (2026-11-04, mediana de 3, nada mais rodando):

| Caso                                | `mean` | p75  | Orçamento | Resultado |
| ----------------------------------- | ------ | ---- | --------- | --------- |
| só a régua                          | 0,371  | 0,30 | ≤ 2       | dentro    |
| arraste remoto (não olho)           | 0,373  | 0,36 | ≤ 4       | dentro    |
| olho anda uma casa                  | 7,38   | 7,22 | ≤ 8       | dentro    |
| bloqueador arrastado uma casa       | 81,1   | 94,6 | ≤ 8       | **10×**   |
| giro de bloqueador com imagem       | 76,7   | 90,1 | —         | como ele  |
| olho e luz em 2 bloqueadores (anda) | 14,5   | 11,0 | —         | —         |

**O bloqueador arrastado estoura o orçamento, e o custo foi aceito (2026-11-04):** só ocorre ao mudar de casa ou de direção, nunca a cada quadro, e a cena de estresse é o pior caso. Reabrir se o painel mostrar travada em mesa real. Onde vai o tempo de um passo (uma rodada): filtro ~12 ms, vistas ~80 ms; o `preparedWalls` de 3300 trechos só ~0,9 ms (900 trechos, ~0,4 ms), então preparar paredes reais e bloqueadores em separado não resolve. A causa é a memória das áreas: o array novo troca o `wallSetIdOf`, e as ~65 luzes acesas da cena mais os olhos voltam todos ao `sightArea`, inclusive os da outra ponta da masmorra. Um `sightArea` de alcance 8 custa 0,73 ms com os 50 e 0,16 ms sem eles. Por isso o custo quase não depende da quantidade (mediana do passo): 1 bloqueador 27 ms, 5 30 ms, 10 37 ms, 25 49 ms, 50 66 ms. O caso "2 bloqueadores" tem o p75 abaixo da média porque a 1ª amostra refaz tudo ao trocar de tabuleiro.

Patrulha (2026-11-08, mediana de 3 antes/depois, com outra sessão rodando testes do server na mesma máquina; "antes" com os 4 arquivos quentes da `HEAD`): régua 0,33/0,43, arraste remoto 0,35/0,42, olho anda uma casa 6,23/6,79, aura muda 5,50/6,31, build frio 36,2/35,8 (dentro da oscilação sob carga). Casos novos ("buildBoardView while patrols walk", `stressPatrolBoardOf`): 20 patrulhas que não são olho nem luz dão um passo 0,77 (orçamento ≤ 4); 20 de olhos ou tochas 6,33 (≤ 8).

Legibilidade do balão (2026-10-28, uma rodada antes/depois sob carga): Hanken 14 semibold substitui a serifa itálica; só o estilo usado ao criar a bolha muda, sem medição de texto por quadro. Régua 0,37/0,66 ms, arraste remoto 0,68/1,05 ms, olho anda uma casa 10,03/10,43 ms, aura muda 13,03/10,44 ms, build frio 39,99/51,09 ms. Os caminhos locais seguem no orçamento; o olho já excedia 8 ms antes. Estes benches não medem rasterização da fonte; os specs conferem zero leitura do relógio e zero construção sem balão, e nenhuma reconstrução/render extra com bolha e câmera paradas.

## Névoa explorada, antes das otimizações (2026-11-30)

`explored-fog.bench.ts`, `mean` em ms, mediana de 3, nada mais rodando na máquina. O olho do jogador anda uma casa com 10% e com 80% da masmorra lembrados.

| Caso                                               | 10%  | 80%  |
| -------------------------------------------------- | ---- | ---- |
| `rasterOfView` de uma visão nova                   | 8,43 | 8,73 |
| `newRunsOf` + `mapWithRuns` do passo               | 0,91 | 0,87 |
| `exploredKnownAreaOf` do mapa inteiro              | 8,15 | 47,2 |
| `sightNowOf` + `buildBoardView` (olho e memória)   | 4,37 | 4,25 |
| assar as folhas + a área conhecida (renderer fake) | 14,5 | 20,5 |

Por passo, o renderer fake contou ~3,9 assados (penumbra, explorado, opaca e área conhecida: 4 quando a visão e a memória mudam juntas) e ~12,1 milhões de texels desfocados (3 folhas × 2048² na cena de 6400 px), com 10% ou 80%: o desfoque é a cena inteira a cada passo, qualquer que seja o trecho novo. A área conhecida cresce com o explorado (×5,8 de 10% para 80%); o raster e o passo da memória não dependem dele. O assar no node mede só a montagem dos `Graphics` (o custo de GPU fica nos texels).

Depois das folhas com fade a 8 texels por casa e do `BlurFilter` em `quality: 3` (2026-12-01), medido pelo mesmo renderer fake no passo do olho de `fog-sheet.spec.ts` (o olho anda uma casa e a memória cresce, sem as repetições do aquecimento do bench, por isso o antes passa dos ~12,1 milhões acima): **10%** de ~20,2 para ~3,09 milhões de texels desfocados por passo e **80%** de ~12,6 para ~1,92 milhões (÷ 6,55, a razão (0,32 / 0,125)²), com 3 passes em vez de 4.

A densidade e os passes (decisão do usuário, 2026-12-01) saíram de uma simulação 1D do blur do Pixi (kernel de 5, força repartida entre passes, textura esticada em bilinear) sobre uma borda dura; a largura da borda é a mesma em todos (~110 px de 10% a 90%):

| Densidade, passes      | Desvio máx. da borda de antes (0,32, 4 passes) | Trabalho (texels × passes) contra antes |
| ---------------------- | ---------------------------------------------- | --------------------------------------- |
| 8 texels, 2 passes     | 4,1/255 (degraus)                              | ~13× menos                              |
| 12 texels, 2 passes    | 6,9/255 (tentado e descartado)                 | ~5,8× menos                             |
| **8 texels, 3 passes** | **1,0/255**                                    | **~8,7× menos**                         |
| 8 texels, 4 passes     | 1,1/255                                        | —                                       | O `pnpm bench` do depois ainda não foi rodado com a máquina quieta (sob carga ele não mede nada). |

Painel `?perf=1` na Mesa de estresse (FPS, quadro p95 e `névoa · assar/s`, névoa bonita × leve: parado com "Animar auras", pan contínuo, zoom e o próprio token andando 10 casas; critério: a bonita até 20% acima da leve no p95). Rodada de 2026-12-01 (Windows 11, `pnpm dev`, Caio na Mesa de estresse, viewport emulado 1280 × 800 no navegador do painel do app): **FPS e p95 ainda não medidos (pendente)**: as quatro situações nas duas aparências, com o painel do navegador à mostra ou num Chrome comum (`?perf=1`). Com o painel do navegador escondido, o host limita a página a 15 quadros por segundo. As duas aparências ficaram presas em 15 FPS e p50/p95 em 66,7/66,9 ms, com o tabuleiro parado (vista 0/s) e a thread principal livre (maior intervalo entre mensagens: 8 ms). A comparação pede a medição com o painel à mostra ou num Chrome comum. O que a rodada mediu:

| Medida (parado, memória à mostra) | Névoa bonita | Névoa leve |
| --------------------------------- | ------------ | ---------- |
| `texturas` (GPU)                  | 86,8 MB      | 141,0 MB   |

A leve pesa mais em textura porque as folhas sem fade ficam na resolução cheia; as com fade assam a 8 texels por casa (3 passes). O back buffer nunca liga: o e2e `explored-fog.spec.ts` lê o `useBackBuffer` de cada renderer pelo gancho `__PIXI_RENDERER_INIT__` do Pixi e confere que o console não tem erro de shader.

## Bundle inicial (`client/dist`, linha de base 2026-11)

O que login e home baixam antes de rodar: o chunk de entrada mais os `modulepreload` do `index.html`. Bytes do arquivo e do `gzip -9` (o `.gz` do `precompress`).

| Medida                                                            | PixiJS no bundle inicial | PixiJS por `import()` (regra 15) |
| ----------------------------------------------------------------- | ------------------------ | -------------------------------- |
| chunk de entrada (bruto)                                          | 2 094 962                | 1 215 649                        |
| chunk de entrada (gzip)                                           | 622 784                  | 363 529                          |
| entrada + preloads (bruto)                                        | 2 699 164                | 1 718 927                        |
| entrada + preloads (gzip)                                         | 810 203                  | 523 797                          |
| chunk `pixi-board-renderer` (gzip, sem os chunks que ele importa) | —                        | ≈ 113 000 (só na primeira mesa)  |

## Linha de base 2026-11 (antes e depois das regras 15–24 e das 1–8 do React)

`pnpm bench`, `main` e a branch alternadas no mesmo minuto (3 rodadas cada), com a máquina a 85% de CPU por outra sessão: os dois lados empatam dentro do ruído. Régua 0,63–0,87 / 0,63–1,05 ms, arraste remoto 0,84–1,06 / 0,61–1,02 ms, build frio 45–61 / 52–61 ms. Nenhum caso do `buildBoardView` piorou; o ganho destas regras está fora do bench (React, GPU, rede), e o painel `?perf=1` (FPS, `texture.mb`, draw calls) na Mesa de estresse ainda não foi medido com a máquina quieta.

`vite build`: chunk de entrada 2 094,96 kB (gzip 629,47 kB) → 1 217,70 kB (gzip 369,85 kB); o `pixi-board-renderer` 143,68 kB (gzip 47,48 kB) só baixa na primeira mesa.
