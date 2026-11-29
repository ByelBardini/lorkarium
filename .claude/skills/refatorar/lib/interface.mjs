// Lente de interface: os deslizes verificáveis da lista de
// docs/context/client/interface.md (a tabela do topo é a fonte dos ids e dos
// níveis). Só o client; lê `className` literal, `cn(…)` e `cva(…)` e o
// `style` de objeto literal. Template com interpolação não é lido.
import { achado } from './achados.mjs';
import { linhaDe } from './ast.mjs';

const CATEGORIA = 'interface';
const CHAMADAS_DE_CLASSE = new Set(['cn', 'cva', 'clsx']);

// O círculo tem significado nestes (ver docs/context/client/design-system.md).
const EXCECOES_DO_RAIO = [
  /\/ui\/radio-group\.tsx$/,
  /\/ui\/switch\.tsx$/,
  /\/ui\/slider\.tsx$/,
  /\/user-avatar\.tsx$/,
  /\/presence-dot\.tsx$/,
  /\/color-picker\//,
];

const COR_LITERAL = /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab)\()/i;
const RAIO_GRANDE = /^rounded(-[trblse]{1,2})?-(full|xl|[2-9]xl)$/;
// em fica de fora: `size-[1.05em]` acompanha a fonte de propósito.
const MEDIDA_ARBITRARIA =
  /^(text|leading|tracking|-?[pm][xytrblse]?|gap(-[xy])?|space-[xy]|w|h|size|min-w|min-h|max-w|max-h|-?(top|left|right|bottom|inset(-[xy])?)|rounded(-[trblse]{1,2})?)-\[-?\d+(\.\d+)?(px|rem)?\]$/;

/** Os achados de interface das fichas do alvo que são do client.
 *
 *  Example: `analisarInterface(contexto) // [{ regra: 'cor-crua', … }]` */
export function analisarInterface(contexto) {
  const { ts } = contexto;
  return contexto
    .fichasDoAlvo()
    .filter((ficha) => ficha.workspace.tipo === 'client' && !ficha.ehTeste)
    .flatMap((ficha) => analisarFicha(ts, ficha));
}

function analisarFicha(ts, ficha) {
  const achados = [];
  const visita = (no) => {
    achados.push(...achadosDoNo(ts, ficha, no));
    ts.forEachChild(no, visita);
  };
  visita(ficha.fonte);
  return achados;
}

function achadosDoNo(ts, ficha, no) {
  if (ts.isJsxAttribute(no)) return achadosDoAtributo(ts, ficha, no);
  if (ts.isCallExpression(no) && ehChamadaDeClasse(ts, no))
    return no.arguments.flatMap((argumento) => achadosDeClasses(ts, ficha, argumento));
  if (ts.isJsxOpeningElement(no) || ts.isJsxSelfClosingElement(no))
    return achadosDoBotaoDeIcone(ts, ficha, no);
  if (ts.isJsxText(no)) return achadosDeReticencias(ficha, no, no.getText(ficha.fonte));
  return [];
}

function ehChamadaDeClasse(ts, chamada) {
  return ts.isIdentifier(chamada.expression) && CHAMADAS_DE_CLASSE.has(chamada.expression.text);
}

function nomeDoAtributo(ts, atributo) {
  return ts.isIdentifier(atributo.name) ? atributo.name.text : atributo.name.getText();
}

function achadosDoAtributo(ts, ficha, atributo) {
  const nome = nomeDoAtributo(ts, atributo);
  const valor = valorDoAtributo(ts, atributo);
  if (!valor) return [];
  if (nome === 'className')
    return ehTextoLiteral(ts, valor) ? achadosDeClasses(ts, ficha, valor) : [];
  if (nome === 'style')
    return ts.isObjectLiteralExpression(valor) ? achadosDoEstilo(ts, ficha, valor) : [];
  if (ehTextoLiteral(ts, valor)) return achadosDeReticencias(ficha, valor, valor.text);
  return [];
}

function valorDoAtributo(ts, atributo) {
  const inicial = atributo.initializer;
  if (!inicial) return null;
  if (ts.isJsxExpression(inicial)) return inicial.expression ?? null;
  return inicial;
}

function ehTextoLiteral(ts, no) {
  return ts.isStringLiteral(no) || ts.isNoSubstitutionTemplateLiteral(no);
}

// Desce por condicional, `&&`, array e objeto (as variantes do `cva`) até as
// strings; o que não é literal (variável, template com `${}`) fica de fora.
function achadosDeClasses(ts, ficha, no) {
  if (ehTextoLiteral(ts, no))
    return classesDoTexto(no.text).flatMap((classe) => achadosDaClasse(ficha, no, classe));
  const filhos = [];
  ts.forEachChild(no, (filho) => {
    if (!ts.isCallExpression(filho)) filhos.push(filho);
  });
  return filhos.flatMap((filho) => achadosDeClasses(ts, ficha, filho));
}

function classesDoTexto(texto) {
  return texto.split(/\s+/).filter(Boolean);
}

// `hover:sm:!-mt-[3px]` → `-mt-[3px]`: o prefixo de estado e o `!` não mudam a regra.
function utilitarioDa(classe) {
  let profundidade = 0;
  let inicio = 0;
  for (let i = 0; i < classe.length; i += 1) {
    if (classe[i] === '[') profundidade += 1;
    else if (classe[i] === ']') profundidade -= 1;
    else if (classe[i] === ':' && profundidade === 0) inicio = i + 1;
  }
  return classe.slice(inicio).replace(/^!/, '');
}

function achadosDaClasse(ficha, no, classe) {
  const regra = regraDaClasse(ficha, utilitarioDa(classe));
  if (!regra) return [];
  const [id, severidade, motivo, sugestao] = regra;
  return [novoAchado(ficha, no, id, severidade, `\`${classe}\`: ${motivo}`, sugestao)];
}

function regraDaClasse(ficha, utilitario) {
  if (/^[a-z-]+-\[/.test(utilitario) && COR_LITERAL.test(utilitario.replace(/^[a-z-]+-\[/, '')))
    return [
      'cor-crua',
      'aviso',
      'cor escrita no código',
      'usar o token do index.css (bg-primary, text-muted-foreground…)',
    ];
  if (RAIO_GRANDE.test(utilitario) && !ehExcecaoDoRaio(ficha))
    return [
      'raio-proibido',
      'info',
      'raio fora do 4 px do design system',
      'usar rounded-sm/rounded-md; pílula só nas exceções do design system',
    ];
  if (utilitario === 'transition-all')
    return [
      'transicao-total',
      'aviso',
      'anima toda propriedade',
      'trocar pela propriedade que muda (transition-colors, -opacity, -transform)',
    ];
  if (MEDIDA_ARBITRARIA.test(utilitario))
    return [
      'valor-arbitrario',
      'info',
      'medida fora da escala do Tailwind',
      'usar o degrau da escala (text-sm, p-2, gap-3)',
    ];
  return null;
}

function ehExcecaoDoRaio(ficha) {
  return EXCECOES_DO_RAIO.some((padrao) => padrao.test(`/${ficha.relativo}`));
}

function achadosDoEstilo(ts, ficha, objeto) {
  return objeto.properties
    .filter((propriedade) => ts.isPropertyAssignment(propriedade))
    .flatMap((propriedade) => achadosDaPropriedade(ts, ficha, propriedade));
}

function achadosDaPropriedade(ts, ficha, propriedade) {
  const valor = propriedade.initializer;
  const trecho = `\`${propriedade.getText(ficha.fonte)}\``;
  if (ehTextoLiteral(ts, valor) && COR_LITERAL.test(valor.text.trim()))
    return [
      novoAchado(
        ficha,
        propriedade,
        'cor-crua',
        'aviso',
        `${trecho}: cor escrita no código`,
        'usar a variável do token (var(--primary)) ou a classe',
      ),
    ];
  if (!ehLiteralFixo(ts, valor)) return [];
  return [
    novoAchado(
      ficha,
      propriedade,
      'estilo-inline',
      'info',
      `${trecho}: style com valor fixo`,
      'usar a classe do Tailwind; style só para valor calculado',
    ),
  ];
}

function ehLiteralFixo(ts, valor) {
  if (ehTextoLiteral(ts, valor) || ts.isNumericLiteral(valor)) return true;
  return ts.isPrefixUnaryExpression(valor) && ts.isNumericLiteral(valor.operand);
}

function achadosDoBotaoDeIcone(ts, ficha, abertura) {
  if (!/Button$/.test(abertura.tagName.getText(ficha.fonte))) return [];
  const atributos = abertura.attributes.properties;
  const tamanho = atributos.find((a) => ts.isJsxAttribute(a) && nomeDoAtributo(ts, a) === 'size');
  const valor = tamanho && valorDoAtributo(ts, tamanho);
  if (!valor || !ehTextoLiteral(ts, valor) || !valor.text.startsWith('icon')) return [];
  if (temNomeAcessivel(ts, ficha, abertura)) return [];
  const mensagem = `\`<${abertura.tagName.getText(ficha.fonte)} size="${valor.text}">\` sem aria-label, aria-labelledby nem filho sr-only`;
  return [
    novoAchado(
      ficha,
      abertura,
      'icone-sem-nome',
      'aviso',
      mensagem,
      'dar aria-label com o verbo da ação',
    ),
  ];
}

// Spread pode trazer o aria-label: sem como saber, não acusa.
function temNomeAcessivel(ts, ficha, abertura) {
  const atributos = abertura.attributes.properties;
  if (atributos.some((a) => ts.isJsxSpreadAttribute(a))) return true;
  const nomes = atributos.filter((a) => ts.isJsxAttribute(a)).map((a) => nomeDoAtributo(ts, a));
  if (nomes.includes('aria-label') || nomes.includes('aria-labelledby')) return true;
  const elemento = abertura.parent;
  return ts.isJsxElement(elemento) && /\bsr-only\b/.test(elemento.getText(ficha.fonte));
}

function achadosDeReticencias(ficha, no, texto) {
  if (!texto.includes('...')) return [];
  const mensagem = `\`${texto.trim()}\`: três pontos em texto da interface`;
  return [
    novoAchado(ficha, no, 'reticencias', 'info', mensagem, 'usar a reticência tipográfica …'),
  ];
}

function novoAchado(ficha, no, regra, severidade, mensagem, sugestao) {
  const linha = linhaDe(ficha.fonte, no.getStart(ficha.fonte));
  return achado(CATEGORIA, regra, severidade, ficha, linha, mensagem, sugestao);
}
