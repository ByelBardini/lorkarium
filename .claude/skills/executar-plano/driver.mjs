#!/usr/bin/env node
// Lê um plano do /planejamento e devolve como o /executar-plano o reparte em
// sessões: de que arquivos cada fase é dona, de quem ela depende, em que onda
// roda, que travas pega e que portas usa. O julgamento é do orquestrador;
// isto é a hipótese.
// Uso: node .claude/skills/executar-plano/driver.mjs <plano> [opções]
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { paraBarras } from '../refatorar/lib/ambiente.mjs';
import { achado } from '../refatorar/lib/achados.mjs';
import { lerFases, lerStatus } from './lib/leitura-do-plano.mjs';
import { TETO_PADRAO, planejarOndas } from './lib/ondas.mjs';
import { montarBrief } from './lib/brief.mjs';
import { SEM_FASES_NA_PASTA, lerPlanoEmPasta } from './lib/plano-em-pasta.mjs';

export const USO = `uso: node .claude/skills/executar-plano/driver.mjs <plano> [opções]
  <plano>           a pasta do plano (ex.: docs/plans/2026-12-01-diario-da-mesa/, com README.md)
                    ou o arquivo único antigo (ex.: docs/plans/2026-11-26-tokens-salvos.md)
  --json            saída em JSON (fases, ondas, achados) em vez do resumo em texto
  --teto <n>        sessões por onda, no máximo (padrão ${TETO_PADRAO})
  --brief <n>       imprime o brief da sessão da fase n`;

/**
 * Lê o plano e devolve status, fases completas, ondas e achados.
 * Example: analisar('docs/plans/2026-11-26-tokens-salvos.md', { teto: 4 }).ondas
 */
export function analisar(caminhoDoPlano, opcoes) {
  const lido = lerPlano(caminhoDoPlano);
  const { fases, ondas, alertas } = planejarOndas(lido.fases, opcoes.teto ?? TETO_PADRAO);
  const ficha = { relativoAoRepo: lido.plano };
  const doGrafo = alertas.map((item) =>
    achado('ondas', item.regra, item.severidade, ficha, 1, item.mensagem),
  );
  const daLeitura = achadosDaLeitura(ficha, lido.fases, lido.semFases);
  return {
    plano: lido.plano,
    status: lido.status,
    ...(lido.pasta ? { pasta: lido.pasta } : {}),
    fases,
    ondas,
    achados: [...lido.achados, ...daLeitura, ...doGrafo],
  };
}

// Arquivo único (`<data>-<slug>.md`, os planos antigos) ou pasta com README.
function lerPlano(caminhoDoPlano) {
  if (!fs.existsSync(caminhoDoPlano)) {
    throw new Error(`${caminhoDoPlano} não existe; esperado docs/plans/<data>-<slug>.md`);
  }
  const plano = paraBarras(caminhoDoPlano).replace(/\/+$/, '');
  if (fs.statSync(caminhoDoPlano).isDirectory()) {
    return { plano, semFases: SEM_FASES_NA_PASTA, ...lerPlanoEmPasta(caminhoDoPlano, plano) };
  }
  const texto = fs.readFileSync(caminhoDoPlano, 'utf8');
  const semFases = 'nenhum "### Fase N — <título>"';
  return { plano, semFases, status: lerStatus(texto), fases: lerFases(texto), achados: [] };
}

/**
 * O brief da sessão da fase `numero`, pronto para o `prompt` do start_session.
 * Example: briefDaFase('docs/plans/2026-11-26-tokens-salvos.md', 2, {})
 */
export function briefDaFase(caminhoDoPlano, numero, opcoes) {
  return montarBrief(analisar(caminhoDoPlano, opcoes), numero);
}

function achadosDaLeitura(ficha, fases, semFases) {
  if (fases.length === 0) {
    const mensagem = `${ficha.relativoAoRepo} não tem ${semFases}`;
    return [achado('leitura', 'plano-sem-fases', 'erro', ficha, 1, mensagem)];
  }
  return fases.flatMap((fase) => achadosDaFase(ficha, fase));
}

function achadosDaFase(ficha, fase) {
  if (fase.imprecisos.length > 0) {
    const citados = fase.imprecisos.map((caminho) => `\`${caminho}\``).join(', ');
    const mensagem = `fase ${fase.numero} cita ${citados} sem o caminho a partir da raiz; ela roda sozinha até o plano declarar **Arquivos:**`;
    return [achado('leitura', 'caminho-impreciso', 'aviso', ficha, 1, mensagem)];
  }
  if (fase.arquivos.length > 0 || fase.specs.length > 0) return [];
  const mensagem = `fase ${fase.numero} não tem arquivo de dono; ela roda sozinha, entre as outras`;
  return [achado('leitura', 'fase-sem-arquivos', 'aviso', ficha, 1, mensagem)];
}

function imprimir(resultado) {
  const linhas = [`${resultado.plano} (${resultado.status ?? 'sem status'})`];
  for (const fase of resultado.fases) {
    const depende = fase.dependeDe.length === 0 ? 'nenhuma' : fase.dependeDe.join(', ');
    linhas.push(
      `  fase ${fase.numero} — ${fase.titulo} · depende de: ${depende} (${fase.origemDaDependencia})`,
    );
  }
  resultado.ondas.forEach((onda, indice) =>
    linhas.push(`  onda ${indice + 1}: ${onda.join(', ')}`),
  );
  for (const item of resultado.achados)
    linhas.push(`  [${item.severidade}] ${item.regra}: ${item.mensagem}`);
  return `${linhas.join('\n')}\n`;
}

export function lerArgumentos(argumentos) {
  const [caminhoDoPlano, ...resto] = argumentos;
  const valorDe = (nome) => {
    const indice = resto.indexOf(nome);
    return indice === -1 ? undefined : Number(resto[indice + 1]);
  };
  return {
    caminhoDoPlano,
    json: resto.includes('--json'),
    teto: valorDe('--teto'),
    brief: valorDe('--brief'),
  };
}

function principal(argumentos) {
  const opcoes = lerArgumentos(argumentos);
  if (!opcoes.caminhoDoPlano || opcoes.caminhoDoPlano.startsWith('--')) {
    process.stderr.write(`${USO}\n`);
    return 2;
  }
  const resultado = analisar(opcoes.caminhoDoPlano, opcoes);
  if (opcoes.brief !== undefined) {
    process.stdout.write(`${montarBrief(resultado, opcoes.brief)}\n`);
    return 0;
  }
  process.stdout.write(
    opcoes.json ? `${JSON.stringify(resultado, null, 2)}\n` : imprimir(resultado),
  );
  return resultado.achados.some((item) => item.severidade === 'erro') ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = principal(process.argv.slice(2));
}
