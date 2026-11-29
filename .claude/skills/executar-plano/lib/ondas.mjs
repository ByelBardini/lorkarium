// Monta o grafo de dependência entre as fases e o reparte em ondas de até
// `teto` sessões. Na dúvida, serializa: uma fase paralela a mais custa um
// conflito de arquivo; uma a menos custa só tempo.
export const TETO_PADRAO = 4;
// Fora da 5432 (pnpm db:up), da 5434 (integração) e da 8333 (S3 do dev); a
// 5470 e a 8370 ficam para o portão do orquestrador.
const BASE_DO_POSTGRES = 5470;
const BASE_DO_S3 = 8370;
const PACOTES_DE_BASE = ['packages/contracts/src/', 'packages/game-core/src/'];

/**
 * Completa cada fase com dependências, travas e portas e devolve as ondas.
 * Example: planejarOndas(lerFases(texto), 4).ondas // [[1], [2, 3], [4]]
 */
export function planejarOndas(fases, teto = TETO_PADRAO) {
  validarTeto(teto);
  const alertas = [];
  const diretas = new Map(
    fases.map((fase, indice) => [fase.numero, dependenciasDe(fase, fases, indice, alertas)]),
  );
  fases.forEach((fase, indice) => resolverDisputas(fase, fases.slice(0, indice), diretas, alertas));
  const completas = fases.map((fase) => ({
    ...fase,
    dependeDe: [...diretas.get(fase.numero)].sort((a, b) => a - b),
    origemDaDependencia: fase.dependenciaDeclarada !== null ? 'declarada' : 'inferida',
    travas: travasDe(fase),
    portas: portasDe(fase),
  }));
  return { fases: completas, ondas: ordenarEmOndas(completas, teto, alertas), alertas };
}

// Arquivo em comum com uma fase anterior obriga a esperar por ela, a não ser
// que a espera já exista por outro caminho (a 3 espera a 2, que espera a 1).
function resolverDisputas(fase, anteriores, diretas, alertas) {
  for (const anterior of anteriores) {
    const comum = arquivoEmComum(fase, anterior);
    if (comum === null || alcanca(diretas, fase.numero, anterior.numero)) continue;
    diretas.get(fase.numero).add(anterior.numero);
    alertas.push(alertaDeDisputa(fase, anterior, comum));
  }
}

function alcanca(diretas, de, ate) {
  const vistos = new Set();
  const pilha = [...diretas.get(de)];
  while (pilha.length > 0) {
    const atual = pilha.pop();
    if (atual === ate) return true;
    if (vistos.has(atual)) continue;
    vistos.add(atual);
    pilha.push(...(diretas.get(atual) ?? []));
  }
  return false;
}

function validarTeto(teto) {
  if (!Number.isInteger(teto) || teto < 1) throw new Error(`--teto ${teto}; esperado inteiro ≥ 1`);
}

function dependenciasDe(fase, fases, indice, alertas) {
  const declarada = fase.dependenciaDeclarada !== null;
  const base = declarada
    ? declaradasExistentes(fase, fases, alertas)
    : inferidas(fase, fases.slice(0, indice));
  const dependeDe = new Set(base);
  if (!fase.soNoFim) return dependeDe;
  for (const outra of fases.slice(0, indice)) dependeDe.add(outra.numero);
  for (const outra of fases.slice(indice + 1).filter((f) => !f.soNoFim))
    dependeDe.add(outra.numero);
  return dependeDe;
}

function declaradasExistentes(fase, fases, alertas) {
  const numeros = fases.map((item) => item.numero);
  const inexistentes = fase.dependenciaDeclarada.filter((numero) => !numeros.includes(numero));
  for (const numero of inexistentes) {
    alertas.push({
      regra: 'dependencia-inexistente',
      severidade: 'erro',
      mensagem: `fase ${fase.numero} depende da fase ${numero}, que não existe; esperado uma de ${numeros.join(', ')}`,
    });
  }
  return fase.dependenciaDeclarada.filter((numero) => numeros.includes(numero));
}

// Sem declaração: depende da anterior sem arquivo (ela roda sozinha), da que
// divide arquivo e da que muda contracts/game-core que outro workspace consome.
function inferidas(fase, anteriores) {
  if (ehBarreira(fase)) return anteriores.map((item) => item.numero);
  return anteriores
    .filter(
      (anterior) =>
        ehBarreira(anterior) || mesmoWorkspace(fase, anterior) || mudaBaseDe(anterior, fase),
    )
    .map((item) => item.numero);
}

function alertaDeDisputa(fase, anterior, comum) {
  return {
    regra: 'arquivo-disputado',
    severidade: 'aviso',
    mensagem: `fase ${fase.numero} se declara independente da fase ${anterior.numero}, mas as duas tocam ${comum}; a ${fase.numero} espera a ${anterior.numero}`,
  };
}

function deDono(fase) {
  return [...fase.arquivos, ...fase.specs];
}

// Sem arquivo de dono, ou citando arquivo sem dizer onde: não dá para provar
// que ela não colide com ninguém, então roda sozinha.
function ehBarreira(fase) {
  return deDono(fase).length === 0 || fase.imprecisos.length > 0;
}

// O BO usa o PO, o service usa o DAO: no mesmo workspace, fases sem declaração
// quase sempre se usam. Entre workspaces, só o contracts e o game-core ligam.
// O arquivo em comum já cai aqui (mesmo arquivo, mesmo workspace).
function mesmoWorkspace(fase, anterior) {
  const meus = new Set(deDono(fase).map(workspaceDe));
  return deDono(anterior).some((caminho) => meus.has(workspaceDe(caminho)));
}

// Pasta declarada ("client/src/features/notes/") cobre tudo abaixo dela.
function arquivoEmComum(fase, outra) {
  const cobre = (a, b) => a === b || (a.endsWith('/') && b.startsWith(a));
  for (const meu of deDono(fase)) {
    const dela = deDono(outra).find((caminho) => cobre(meu, caminho) || cobre(caminho, meu));
    if (dela !== undefined) return meu.length >= dela.length ? meu : dela;
  }
  return null;
}

function mudaBaseDe(anterior, fase) {
  const pacotes = PACOTES_DE_BASE.filter((pacote) =>
    anterior.arquivos.some((caminho) => caminho.startsWith(pacote)),
  );
  if (pacotes.length === 0) return false;
  const daBase = new Set(pacotes.map(workspaceDe));
  return deDono(fase).some((caminho) => !daBase.has(workspaceDe(caminho)));
}

export function workspaceDe(caminho) {
  const [primeiro, segundo] = caminho.split('/');
  return primeiro === 'packages' ? `packages/${segundo}` : primeiro;
}

function travasDe(fase) {
  return [...(fase.migracao ? ['migracao'] : []), ...fase.docs.map((doc) => `doc:${doc}`)];
}

function portasDe(fase) {
  if (!fase.integracao) return null;
  return { postgres: BASE_DO_POSTGRES + fase.numero, s3: BASE_DO_S3 + fase.numero };
}

// Kahn em camadas: a onda são as prontas, cortadas pelo teto; a sobra segue
// pronta para a próxima. Ciclo não gera onda nenhuma.
function ordenarEmOndas(fases, teto, alertas) {
  const dependenciasDaFase = new Map(fases.map((fase) => [fase.numero, fase.dependeDe]));
  const feitas = new Set();
  let pendentes = fases.map((fase) => fase.numero);
  const ondas = [];
  while (pendentes.length > 0) {
    const prontas = pendentes.filter((numero) =>
      dependenciasDaFase.get(numero).every((dep) => feitas.has(dep)),
    );
    if (prontas.length === 0) return registrarCiclo(pendentes, fases, alertas);
    const onda = prontas.slice(0, teto);
    ondas.push(onda);
    for (const numero of onda) feitas.add(numero);
    pendentes = pendentes.filter((numero) => !feitas.has(numero));
  }
  return ondas;
}

function registrarCiclo(pendentes, fases, alertas) {
  const emCiclo = pendentes.filter((numero) =>
    fases.find((fase) => fase.numero === numero).dependeDe.some((dep) => pendentes.includes(dep)),
  );
  alertas.push({
    regra: 'ciclo-de-dependencia',
    severidade: 'erro',
    mensagem: `as fases ${emCiclo.join(', ')} dependem umas das outras em ciclo`,
  });
  return [];
}
