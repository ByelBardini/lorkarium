# Telas — mockup com os componentes reais

Toda tela nova ou mudada aparece antes das fases, para a surpresa vir no plano e não na implementação. O mockup é **ideia**: monta a tela com os componentes e tokens de verdade e dados fixos, sem store, serviço, renderer, `loader` nem lógica. Leia `docs/context/client/interface.md` antes da primeira tela.

## Onde e como

- `docs/plans/<data>-<slug>/telas/<nome>.mockup.tsx`, **uma tela por arquivo**, nome em `[a-z0-9-]` e `export default` do componente. Outros `.tsx` da pasta são apoio importável (uma lista de dados, um pedaço repetido) e não viram rota.
- Importa de `@/components/` (primitivas de `@/components/ui/` inclusas), de `@/lib/` puro e dos pacotes do client (`lucide-react`). Nada de `@/stores`, `@/services`, `@/renderer`: o que a tela nova vai ter de próprio é desenhado ali, na pasta das telas.
- **Dados fixos verossímeis em pt-BR**: nomes de mesa, personagem e jogador de verdade ("Coroa de Cinzas", "Bia", "Orc batedor"), números plausíveis, texto do tamanho real (o título comprido que quebra a linha também). Nada de "Lorem ipsum" nem "Item 1".
- **Os estados obrigatórios como telas próprias**: `<nome>-vazio`, `<nome>-erro`, e `-carregando`, `-desconectado`, `-recusado` quando a região os tem. Cada um com o texto final, não "mensagem de erro aqui".
- **Variantes** (`<nome>-a`, `<nome>-b`, no máximo 3) só quando o layout está em aberto no grill; senão, uma tela. Escolhida a variante, apague as outras antes de publicar de novo.
- Tabuleiro, PixiJS ou estado ao vivo: o painel em volta e um retângulo `bg-muted` no lugar do tabuleiro.

## Antes de publicar

Confira cada tela contra o `interface.md`: a direção (acento único, sem sombra, raio de 4 px), os anti-padrões (card dentro de card, ícone decorativo, texto de enchimento, tudo centralizado), o texto (`…`, aspas curvas, verbo com objeto, `tabular-nums`) e os cinco estados. O que a regra proíbe e a tela precisa é pergunta do grill, não exceção silenciosa.

## Publicar

1. `pnpm --filter @lorkarium/client mockup docs/plans/<data>-<slug>/telas docs/plans/<data>-<slug>/.mockup` (rode da raiz; os caminhos são relativos a ela). A última linha do stdout é o caminho do `index.html` gerado, autocontido (JS, CSS e fontes inline), com uma rota `#<nome>` por tela. A saída vai **dentro da pasta do plano**: a padrão, no `%TEMP%`, está fora do que a sessão pode anexar, e o `publish_files` recusa.
2. **Um artifact por plano.** Primeira vez: `mcp__claude-artifacts__publish_files` com só esse arquivo (`as: "index.html"`, `path`: o caminho absoluto do `.mockup/index.html`) e `title` "Telas — <título do plano>". Na volta (tela mudada, variante escolhida): `get_artifact` com o `slug` anotado no README para ter a `base_version`, e `publish_files` com o mesmo `slug`. Nunca um artifact novo por rodada.
3. No README, a seção `## Telas`: a linha `Artifact: <link>` e o `slug`, uma linha por tela (``- `#<nome>` — <o que mostra>``) e a **reação** do usuário a cada uma (aprovada, mudou o quê). O brief das fases de client copia esta seção inteira.

O pane do navegador não abre `file://`: confira pelo artifact publicado. Tela que falha no build é import de `@/stores` ou `@/services`, ou nome fora de `[a-z0-9-]`.
