# Site — capturas e imagens de compartilhamento

Detalhe de [`../site.md`](../site.md).

## Capturas do app

Seis capturas reais do app, tiradas em 2026-12-03 a 1440×900 em escala 2 (Playwright, Chromium com SwiftShader), na mesa de vitrine “Os Sinos de Vharn” com o **Kaoru**. Os scripts e a semeadura não são versionados; a receita é esta. O recorte é `sharp.extract` sobre a tela inteira (pixels da imagem 2880×1800), sem redesenhar nem mudar conteúdo: o `clip` do Playwright mancha o WebGL.

| Arquivo        | Tamanho   | Conta | Recorte                                                       | Mostra                                                                                                                                                                                  |
| -------------- | --------- | ----- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preparar.png` | 2400×1500 | Bia   | `extract({ left: 112, top: 178, width: 2400, height: 1500 })` | Biblioteca aberta (pastas Mapas, Lugares › Vharn, Personagens, os dois grids) ao lado do mapa principal de Lork, com a região Vharn marcada e o cartão dela (“Documento: Vharn”, Abrir) |
| `mapa.png`     | 2400×1500 | Caio  | `extract({ left: 130, top: 186, width: 2400, height: 1500 })` | Grid “Cripta sob o sino” na visão do jogador: Kaoru com a tocha no corredor, a sala oeste de onde veio em cinza (explorado), o resto preto                                              |
| `combate.png`  | 2400×1500 | Bia   | `extract({ left: 480, top: 180, width: 2400, height: 1500 })` | Grid “Estrada de Vharn” na rodada 3, vez do Ogro (arte “ferido” pela fase da barra), Envenenado 2 e Amedrontado 1 com ícone, selo do ciclo “Dia e noite” em Noite, painel de combate    |
| `chat.png`     | 2400×1500 | Bia   | tela inteira, `resize(2400, 1500)`                            | Chat da mesa aberto sobre o grid: Bia narra, Kaoru (Caio) fala com o balão sobre o token, sussurro pra Caio, `2d20kh1+5` com vantagem                                                   |
| `dice.png`     | 2880×1800 | Bia   | tela inteira, sem recorte                                     | `1d20+4d6+5` pela bandeja, capturado no instante em que o aviso “Bia rolou” mostra o total (37), com os dados 3D ainda na tela                                                          |
| `grupo.png`    | 2400×1500 | Bia   | tela inteira, `resize(2400, 1500)`                            | Amigos com o Caio online e o card de perfil dele (foto, banner, 814 rolagens, 37 críticos, mesa em comum, bio)                                                                          |

`hero.png`, `tracker.png` e `feature-{board,combat,play}.png` são de 2026-10-29/31 e mostram o token Kael. A home não as usa mais, mas ficam: os guias as mostram (`GUIDE_SHOTS` de `src/lib/guide-schema.ts`, `shot:` no frontmatter) e a `hero.png` é o `screenshot` do JSON-LD (`site-layout.astro`). Refazer ou apagar uma delas mexe nos guias.

### Ambiente isolado

Nada do `pnpm dev` nem do Postgres do `pnpm db:up`: containers próprios em porta única, derrubados no fim.

1. Postgres 17 `postgres:17-alpine` na 5491 com o banco `lorkarium_showcase_20261203`; SeaweedFS `chrislusf/seaweedfs:4.48` na 8391 com o `infra/compose/seaweedfs/s3.json`; bucket `lorkarium-showcase-20261203` (o server cria no boot). `pnpm db:migrate` e `pnpm db:seed-dev` com esse `DATABASE_URL`.
2. Server na 3334 (`PORT=3334 HOST=127.0.0.1 S3_ENDPOINT=http://localhost:8391 S3_BUCKET=… SMTP_URL= APP_PUBLIC_URL=http://localhost:5175`, `tsx src/index.ts`) e client por `client/vite.e2e-tmp.config.ts --port 5175 --strictPort` (o proxy dele aponta para a 3334).
3. Plano **Lenda** para Bia e Caio **só nesse banco**: `UPDATE users SET plan = 'lenda' WHERE username IN ('bia','caio')` (fases da barra, imagem nas fases do ciclo, banner). O card do Caio: `UPDATE users SET natural20_count = 37, rolls_count = 812` (o 814 inclui as duas rolagens da captura).
4. Login por `POST /api/auth/login` uma vez por conta (o limite é 5 por minuto) e o cookie `lk_session` reaproveitado no navegador e no `socket.io-client`. A semeadura usa as rotas e os eventos do próprio app (`token:createMany`, `combat:start`/`nextTurn`, `cycle:define`/`chooseNext`, `wall:createMany`, `chat:send`, `dice:roll`).

### Arte

- **Kaoru:** o “Retrato do token” do artifact https://claude.ai/artifact/U9HWDvEWsZ3mE4QaiudHDF (o SVG do rosto e do corpo, sem o anel dourado, que o app desenha), exportado em PNG 512×512 de fundo transparente pelo Chromium do Playwright. Nenhuma outra arte do Kaoru.
- Mapas, ogro, ciclo e perfil são SVG desenhados para a vitrine e rasterizados pelo Chromium: estrada na floresta e cripta (1920×1152, 20 × 12 casas de 96 px), o continente de Lork (2400×1500: Vharn, Pedrafria, Forte Cinzento, Brejo Alto, Picos de Ferro, Mata de Ossos), o Ogro das Cinzas normal e “ferido”, sol e lua das fases (256 px), a foto (d20 em fundo verde-azulado) e o banner (serras ao pôr do sol) do Caio.

### A mesa

1. Bia cria “Os Sinos de Vharn” (D&D 5e), Caio entra pelo código e vira jogador. Pastas públicas Mapas, Lugares e Personagens.
2. Grid “Estrada de Vharn” (grupo, visão desligada): Kaoru (retrato, 38/45), Lyra (22/27) e Thoren (6/32) do Caio; Ogro das Cinzas 2×2 (41/68, fase da barra até 65% com a arte “ferido”); Bandido 1–6 (44/66 somados). Iniciativa Lyra 19, Bandidos 15 (juntos), Kaoru 14, Ogro 11, Thoren 8; ciclo “Dia e noite” (Dia, Noite) da mesa, Noite escolhida na rodada 2; “Próximo turno” até a vez do Ogro na rodada 3; depois Envenenado 2 e Amedrontado 1 no Ogro, Concentrando sem limite na Lyra, Abençoado 8 em Kaoru e Thoren.
3. Grid “Cripta sob o sino”: visão Escuro com “lembrar o explorado”; sala oeste, corredor, cripta norte e sala leste fechadas por paredes, porta aberta entre a sala oeste e o corredor; Kaoru com tocha (luz 3/6, cor tocha). Com a página do Caio aberta, o Kaoru anda casa a casa de (2,7) até (10,5): o client do Caio grava a sala oeste como explorada.
4. Biblioteca: documento “Vharn” (abas Geral, História, NPCs; prévia com resumo e capa) em Lugares; mapa “Lork” principal em Mapas, com a região Vharn (polígono `#b0412e`, ligada ao documento) e o alfinete Forte Cinzento; tokens salvos Ogro das Cinzas e Bandido na pasta “Estrada de Vharn”.
5. Perfil do Caio: cor `#3fb8a8`, bio, foto e banner; Bia pede amizade pelo @ e o Caio aceita; Bia vota 👍 nele (o card mostra “Sem votos suficientes” abaixo de 5 votos).

### Cada captura

- **preparar:** Bia abre o mapa principal, clica na região Vharn, abre a Biblioteca e a pasta Lugares. O app abre o documento numa aba própria, no lugar do mapa: por isso a print mostra o cartão da região, e não o documento ao lado.
- **mapa:** Bia ativa a cripta para o grupo; na página do Caio, clicar na aba do grid, fazer a caminhada do item 3, recolher o painel (botão Combate do trilho) e capturar.
- **combate:** Bia ativa a estrada e clica na aba do grid (o zoom de 97% corta o Bandido 4 à direita).
- **chat:** numa visita limpa, Kaoru vai para (3,3) para o balão ficar acima do chat; “Abrir chat”, a alça do chat arrastada para cima até ~y 375 (CSS); as falas: Bia narra, Kaoru, sussurro da Bia pro Caio, Bia pede vantagem, Caio rola `2d20kh1+5`, Kaoru fala de novo, captura com o balão aberto. O Kaoru volta a (5,6) depois. O histórico é só local: refazer as falas para refazer a print.
- **dice:** painel Dados, fórmula `1d20+4d6+5`, Rolar; capturar assim que “Bia rolou” aparece, antes de os dados sumirem. Nenhuma face é escolhida.
- **grupo:** o Caio conectado por socket (fica online); Bia em Amigos, botão do card ao lado do Caio.

## Imagens de compartilhamento

- `public/og.png` (1200×630, Open Graph da landing): refeito em 2026-10-31 no visual da repaginada — a cena SVG do hero à direita, “Mapas e combate / para o seu RPG” em Cinzel caixa alta com a brasa —, pelo Chromium do Playwright com as fontes da marca e comprimido pelo `sharp` em PNG de paleta. Refazer só se a marca ou a manchete mudar.
- `public/og-recursos.png` (1200×630, hub e guias): gerados em 2026-11-20 por `pnpm --filter @lorkarium/site og:images` (`site/scripts/og-images.ts`, versionado): o `og.png` de fundo, a manchete coberta pelo degradê escuro e a do hub em Cinzel (brasa + pergaminho) com a linha de apoio em Hanken, `sharp` em PNG de paleta. Refazer depois de refazer o `og.png` ou de mudar a manchete de um hub.
- `.github/social-preview.png` (1280×640, 158 KB, a imagem do repositório no GitHub): gerada em 2026-11-18 do mesmo jeito, a partir do `site/dist` (build de produção) servido ao Chromium do Playwright por `page.route`, com movimento reduzido: só o hero, o wordmark do header (logo + LORKARIUM), “Mesa virtual open source” (brasa) / “para RPG de mesa” (pergaminho) e a linha “Grid, iniciativa, dados 3D e fichas em tempo real. No navegador e no Windows · AGPL-3.0”; depois `sharp` `png({ palette: true })`. O script foi temporário. O GitHub não tem API para ela: sobe à mão em Settings → General → Social preview. Refazer junto com o `og.png`.
