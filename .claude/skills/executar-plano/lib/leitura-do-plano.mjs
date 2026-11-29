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
