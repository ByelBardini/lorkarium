# Grill — entrevista pela árvore de decisões

O objetivo é o entendimento comum antes da primeira linha do plano: cada decisão que o pedido deixa em aberto é resolvida, na ordem em que uma depende da outra. O que o código, o spec ou a pesquisa respondem não vira pergunta.

## A árvore

Desça nesta ordem. Um galho só abre depois que o de cima está fechado, porque a resposta de cima muda as perguntas de baixo.

1. **Escopo**: o que entra e o que fica de fora; uma entrega ou várias.
2. **Comportamento**: o que acontece em cada ação, inclusive o caso de fronteira (lista cheia, item apagado por outro, comando repetido).
3. **Quem pode**: mestre, co-mestre, jogador, espectador, dono do token (spec §3.9). O que cada um vê e o que cada um faz.
4. **Dado e contrato**: o que persiste e o que é efêmero; HTTP ou evento; o DTO que atravessa; a versão de estado (spec §5.5).
5. **Onde mora a regra**: game-core (o client também calcula), BO do módulo (permissão e caso de uso) ou só o client (estado local).
6. **Tela**: o que aparece, onde, e a forma dos estados (o galho do `telas.md`).
7. **Teste**: a camada de cada cenário (SKILL.md, "Camadas dos cenários") e o que falta de ferramenta.

## Como perguntar

- **Explore antes de perguntar.** Leu o `docs/context` da área e o código antes da pergunta: a recomendação nasce do que existe, e uma pergunta que a leitura responderia é tempo do usuário jogado fora.
- **Uma pergunta por chamada** de `AskUserQuestion` quando a resposta abre galho (escopo, comportamento, quem pode). Até 4 na mesma chamada só para folhas independentes, cuja resposta não muda nenhuma outra (o texto de um botão, o limite de um campo).
- **Recomendação primeiro**: a opção recomendada é a primeira, com "(Recomendado)" no rótulo; a `description` de cada opção diz a consequência prática, e a da recomendada, o porquê.
- **Conteste a contradição.** Resposta que bate no `docs/spec.md`, num `docs/context/` ou numa resposta anterior volta como pergunta, citando os dois lados ("o §7.3 diz que o autor vem da sessão; a resposta 2 manda o autor no payload — qual vale?"). Não escolha em silêncio.
- **Estado obrigatório não é pergunta.** Vazio, carregando, erro, desconectado e recusado pelo server sempre existem (`docs/context/client/interface.md`). Pergunte só a forma, e só se houver mais de uma defensável (skeleton × texto; desfazer a prévia × manter com aviso).
- **Dependência nova, tabela nova, env var, rota sem autenticação, dado sem isolamento por campanha**: sempre pergunta, com o custo na descrição.

## Fechar a árvore

Quando nenhum galho tem decisão em aberto, mostre o resumo, um item por decisão, na ordem da árvore:

```
1. Escopo — <decisão>. Porque <motivo>. Fechou: <o que ela tirou da mesa>.
2. Quem pode — <decisão>. Porque <motivo>. Fechou: <…>.
```

E pergunte se está certo antes de escrever (`AskUserQuestion`: "Ok, escrever o plano (Recomendado)" / "Corrigir um item"). Correção reabre o galho do item e os de baixo dele. Só com o "ok" a pasta é escrita; o resumo vira a tabela "Decisões tomadas" do README.
