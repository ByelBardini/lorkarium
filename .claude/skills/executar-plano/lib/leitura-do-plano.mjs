// Lê o markdown de um plano do /planejamento: o status e, de cada
// "### Fase N — <título>", os caminhos de que a fase é dona, os specs, os docs
// e as marcas que mudam como ela roda (migração, integração, bench, fim).
const TITULO_DA_FASE = /^### Fase (\d+)\s*[—–-]\s*(.+?)\s*$/;
const FIM_DA_SECAO = /^#{1,3} /;
const PASSO = /^(\d+)\.\s/;
const CRASES = /`([^`]+)`/g;
// Caminho do repo: segmentos de palavra separados por "/", sem "../", URL,
// alias (`@lorkarium/x`) nem placeholder (`<slug>`).
const CAMINHO = /^\.?[A-Za-z0-9_][A-Za-z0-9_.[\]-]*(\/[A-Za-z0-9_.[\]*-]+)*\/?$/;
const DOCS_DA_RAIZ = new Set(['AGENTS.md', 'CLAUDE.md']);
// Só conta como caminho de dono o que começa numa pasta da raiz: planos antigos
// abreviam (`campaign-export.dao.ts`, `direct-messages/x.ts`), e um palpite
// sobre onde isso mora vira um arquivo disputado sem ninguém saber.
const RAIZES = new Set([
  'client',
  'server',
  'packages',
  'e2e',
  'desktop',
  'site',
  'docs',
  'infra',
  'scripts',
  '.claude',
  '.github',
  '.husky',
]);
const EXTENSAO = /\.[a-z]{2,5}$/;

export function lerStatus(texto) {
  const linha = texto.split(/\r?\n/).find((atual) => /^>\s*\*\*Status:\*\*/.test(atual));
  if (!linha) return null;
  return linha.replace(/^>\s*\*\*Status:\*\*\s*/, '').trim();
}

export function lerFases(texto) {
  return blocosDasFases(texto.split(/\r?\n/)).map(lerFase);
}

function blocosDasFases(linhas) {
  const blocos = [];
  let atual = null;
  for (const linha of linhas) {
    const titulo = TITULO_DA_FASE.exec(linha);
    if (titulo) blocos.push((atual = { numero: Number(titulo[1]), titulo: titulo[2], linhas: [] }));
    else if (FIM_DA_SECAO.test(linha)) atual = null;
    else if (atual) atual.linhas.push(linha);
  }
  return blocos;
}

// Plano em pasta: o arquivo da fase começa com "# Fase N — <título>" e o resto
// dele é a fase. O número e o título do índice só valem se o título faltar.
const TITULO_DO_ARQUIVO = /^#{1,3} Fase (\d+)\s*[—–-]\s*(.+?)\s*$/;
const LINHA_DO_INDICE = /^- \[Fase (\d+)\s*[—–-]\s*(.+?)\]\(([^)]+)\)(.*)$/;

/**
 * Lê o arquivo de uma fase de plano em pasta com a mesma regra do arquivo único.
 * Example: lerFaseDoArquivo('# Fase 2 — DAO\n\n1. ...', { numero: 2, titulo: 'DAO' }).numero // 2
 */
export function lerFaseDoArquivo(texto, doIndice) {
  const linhas = texto.split(/\r?\n/);
  const indiceDoTitulo = linhas.findIndex((linha) => TITULO_DO_ARQUIVO.test(linha));
  const titulo = indiceDoTitulo === -1 ? null : TITULO_DO_ARQUIVO.exec(linhas[indiceDoTitulo]);
  return lerFase({
    numero: titulo ? Number(titulo[1]) : doIndice.numero,
    titulo: titulo ? titulo[2] : doIndice.titulo,
    linhas: linhas.filter((_, indice) => indice !== indiceDoTitulo),
  });
}

/**
 * O `**Arquivos:**` e o `**Depende de:**` como o arquivo da fase os escreve.
 * Example: camposDoArquivo('**Arquivos:** `client/src/x.ts`').arquivos // ['client/src/x.ts']
 */
export function camposDoArquivo(texto) {
  return camposDeclarados(texto.split(/\r?\n/));
}

/**
 * As linhas de `## Fases` do README, na ordem: número, título, arquivo e o que a linha declara.
 * Example: lerIndice('## Fases\n\n- [Fase 1 — DTO](fase-01-contracts-dto.md) · Depende de: nenhuma')[0].arquivo // 'fase-01-contracts-dto.md'
 */
export function lerIndice(readme) {
  const linhas = (secaoDoMarkdown(readme, 'Fases') ?? '').split('\n');
  return linhas.flatMap((linha) => {
    const partes = LINHA_DO_INDICE.exec(linha.trim());
    return partes ? [linhaDoIndice(partes)] : [];
  });
}

function linhaDoIndice(partes) {
  const campos = partes[4].split('·').map((campo) => campo.trim());
  const campo = (nome) => campos.find((atual) => atual.startsWith(`${nome}:`));
  const arquivos = campo('Arquivos');
  return {
    numero: Number(partes[1]),
    titulo: partes[2],
    arquivo: partes[3].replace(/^\.\//, ''),
    dependeDe: dependenciaDe(campo('Depende de')),
    arquivos: arquivos === undefined ? null : caminhosDe(arquivos),
  };
}

/**
 * O corpo da seção `## <prefixo>…` até a próxima `##`, ou null sem a seção.
 * Example: secaoDoMarkdown('## Telas\n\nlink\n## Fases', 'Telas') // 'link'
 */
export function secaoDoMarkdown(texto, prefixo) {
  const linhas = texto.split(/\r?\n/);
  const inicio = linhas.findIndex((linha) => linha.startsWith(`## ${prefixo}`));
  if (inicio === -1) return null;
  const resto = linhas.slice(inicio + 1);
  const fim = resto.findIndex((linha) => /^#{1,2} /.test(linha));
  return resto
    .slice(0, fim === -1 ? undefined : fim)
    .join('\n')
    .trim();
}

function lerFase(bloco) {
  const passos = passosDe(bloco.linhas);
  const declarados = camposDeclarados(bloco.linhas);
  // O passo 1 cita o alvo do /testar (leitura) e o último, os docs: o que a
  // fase cria ou edita está entre os dois.
  const meio = passos.slice(1, -1);
  const extraidos = meio.flatMap(caminhosDe);
  const deDono = declarados.arquivos ?? extraidos;
  const specs = unicos([...deDono, ...passos.flatMap(caminhosDe)].filter(ehSpec));
  const arquivos = unicos(deDono.filter((caminho) => !ehSpec(caminho) && !ehDoc(caminho)));
  const texto = bloco.linhas.join('\n');
  return {
    numero: bloco.numero,
    titulo: bloco.titulo,
    texto: texto.trim(),
    arquivos,
    specs,
    imprecisos: declarados.arquivos ? [] : unicos(meio.flatMap(imprecisosDe)),
    docs: unicos(caminhosDe(passos.at(-1) ?? '').filter(ehDoc)),
    dependenciaDeclarada: declarados.dependeDe,
    migracao:
      arquivos.some((caminho) => caminho.endsWith('.po.ts')) || texto.includes('db:generate'),
    integracao: specs.some((caminho) => caminho.startsWith('server/test/integration/')),
    bench: texto.includes('pnpm bench'),
    soNoFim: /\be2e\b/i.test(bloco.titulo) || specs.some((caminho) => caminho.startsWith('e2e/')),
  };
}

// Um passo é a linha "N. " mais as linhas recuadas que a seguem.
function passosDe(linhas) {
  const passos = [];
  for (const linha of linhas) {
    if (PASSO.test(linha)) passos.push(linha);
    else if (passos.length > 0 && /^\s+\S/.test(linha)) passos[passos.length - 1] += `\n${linha}`;
  }
  return passos;
}

function camposDeclarados(linhas) {
  const campo = (nome) => linhas.find((linha) => linha.startsWith(`**${nome}:**`));
  const arquivos = campo('Arquivos');
  return {
    arquivos: arquivos === undefined ? null : caminhosDe(arquivos),
    dependeDe: dependenciaDe(campo('Depende de')),
  };
}

function dependenciaDe(linha) {
  if (linha === undefined) return null;
  return [...linha.matchAll(/\d+/g)].map((numero) => Number(numero[0]));
}

function tokensDe(texto) {
  return [...texto.matchAll(CRASES)]
    .flatMap((trecho) => trecho[1].split(/\s+/))
    .map((token) => token.replace(/[,.;:)]+$/, ''));
}

function ehCaminhoDaRaiz(token) {
  if (DOCS_DA_RAIZ.has(token)) return true;
  return token.includes('/') && CAMINHO.test(token) && RAIZES.has(token.split('/')[0]);
}

export function caminhosDe(texto) {
  return tokensDe(texto).filter(ehCaminhoDaRaiz);
}

// Nome de arquivo sem a pasta da raiz: a fase toca algo, mas não diz onde.
function imprecisosDe(texto) {
  return tokensDe(texto).filter(
    (token) => !ehCaminhoDaRaiz(token) && CAMINHO.test(token) && EXTENSAO.test(token),
  );
}

export function ehSpec(caminho) {
  return /\.(spec|bench)\.[cm]?[jt]sx?$/.test(caminho) || /(^|\/)test\//.test(caminho);
}

export function ehDoc(caminho) {
  return caminho.startsWith('docs/context/') || DOCS_DA_RAIZ.has(caminho);
}

function unicos(lista) {
  return [...new Set(lista)];
}
