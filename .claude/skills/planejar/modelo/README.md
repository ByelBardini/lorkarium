# Plano: diário da mesa

> **Status:** aguardando aprovação
> **Data:** 2026-12-01
> **Pedido original:** um diário por mesa, onde o mestre registra o resumo de cada sessão e os jogadores leem.
> **No spec:** §3.x (escopo), fase N do §11, critérios do §13 que ele toca

## Contexto

Reformulação do pedido em 2–3 frases (o quê, para quem, qual problema) e o que a pesquisa mostrou: abordagens comuns, trade-offs, boa prática de hoje, com o link de cada fonte.

## Decisões tomadas

| Pergunta     | Escolha                  | Por quê                                                        |
| ------------ | ------------------------ | -------------------------------------------------------------- |
| Quem escreve | Só o mestre e co-mestres | O diário é a versão oficial da mesa; jogador comenta no chat   |
| Persistência | Tabela própria           | A entrada vive mais que a sessão ao vivo e entra na exportação |

## O que já existe e será reaproveitado

- `client/src/components/form-field.tsx` — o campo com rótulo e erro do formulário da entrada

## O que será criado do zero

- O DTO da entrada do diário — nenhum contrato de texto livre por mesa existe hoje

## Telas

Artifact: https://claude.ai/code/artifact/<slug> · slug `<slug>`

- `#diario` — a lista das entradas, a mais nova no topo. Reação: aprovada.
- `#diario-vazio` — mesa sem entrada, com o caminho para a primeira. Reação: trocar o texto.
- `#diario-erro` — a lista não carregou, com "Tentar de novo". Reação: aprovada.

## Fases

- [Fase 1 — Contrato da entrada do diário](fase-01-contracts-exemplo.md)
- [Fase 2 — Aba do diário](fase-02-client-exemplo.md)

## Fora do escopo

- Comentário de jogador na entrada — fica no chat; volta se o uso pedir.
