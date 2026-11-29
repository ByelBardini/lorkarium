# Enquadramento da borda redonda (contracts)

Qual parte da imagem a borda redonda mostra, salvo ao lado da borda; a imagem fica intacta. Regra e desenho: [`tokens.md`](../tokens.md) (Aparência).

- `board/token-framing.dto.ts` — `TOKEN_FRAMING_ZOOM_MIN` (0,84 = 2 × `ROUND_RADIUS_SHARE`: o disco encosta no lado curto da imagem, o menor zoom que ainda o cobre) e `TOKEN_FRAMING_ZOOM_MAX` (3), a faixa do recorte do client. `tokenFramingDto` `{ x, y, zoom }` estrito: `x`/`y` ∈ [0, 1] (fração da largura e da altura da imagem que fica no centro do token), `zoom` ∈ [0,84, 3] (multiplica o encaixe "cover"). NaN e ±Infinity passam até o refine para a recusa citar o valor: "x 1.01 is invalid; expected 0 to 1", "zoom 3.1 is invalid; expected 0.84 to 3". `null` ao lado = centralizado no zoom 1 (o de antes). Exportado no `index.ts`.
- Onde viaja (sempre ao lado do `frame`):

| DTO                                                    | `framing`                              | por quê                                                                             |
| ------------------------------------------------------ | -------------------------------------- | ----------------------------------------------------------------------------------- |
| `tokenDto` (`token.dto.ts`), `characterDto`            | `tokenFramingDto \| null`, obrigatório | o server sempre manda; igual para todo público (aparência não é segredo)            |
| `createTokenCommandDto` (e `newTokenDto`, colagem)     | `nullable().default(null)`             | como o `frame` padrão `square`; o `savedTokenBodyDto` herda (json antigo lê `null`) |
| `updateTokenCommandDto`                                | `nullable().optional()`                | ausente mantém                                                                      |
| `tokenStyleDto` (`token:restyleMany` / `restyledMany`) | `nullable().optional()`                | sozinho já é estilo; `null` recentraliza; a mensagem do estilo vazio o cita         |
| `tokenFormDto` (e `savedTokenFormDto`)                 | `nullable().default(null)`             | forma antiga no jsonb do token salvo continua lendo                                 |
| `tokenFormChangedDto` (`token:formChanged`)            | `tokenFramingDto \| null`, obrigatório | a forma nova traz o enquadramento dela                                              |

- Só a borda `round` o usa; a `square` (contain) guarda sem usar. A imagem de fase da barra principal aparece centralizada (o `framing` é da imagem do token ou da forma).

Specs: `test/board/token-framing.dto.spec.ts` (faixas, bordas, NaN/Infinity, estrito) e os cenários de `framing` em `token.dto.spec.ts`, `token-appearance.dto.spec.ts`, `token-form.dto.spec.ts`, `character-entity.dto.spec.ts`, `saved-token.dto.spec.ts`, `token-group.dto.spec.ts`.
