#!/usr/bin/env node
// Pega ou solta uma trava da execução de um plano (ver lib/travas.mjs). É o
// comando que o brief de cada fase manda rodar em volta da migração e dos docs.
// Uso: node .claude/skills/executar-plano/trava.mjs pegar|soltar <pasta-da-execucao> <trava> <fase> [--espera <min>]
import process from 'node:process';
import { pegarTrava, soltarTrava } from './lib/travas.mjs';

const USO =
  'uso: node .claude/skills/executar-plano/trava.mjs pegar|soltar <pasta-da-execucao> <trava> <fase> [--espera <min>]';
const ESPERA_PADRAO_MIN = 15;

function principal([acao, pasta, trava, fase, ...resto]) {
  if (!['pegar', 'soltar'].includes(acao) || !pasta || !trava || !/^\d+$/.test(fase ?? '')) {
    process.stderr.write(`${USO}\nrecebido: ${[acao, pasta, trava, fase].join(' ')}\n`);
    return 2;
  }
  const indice = resto.indexOf('--espera');
  const minutos = indice === -1 ? ESPERA_PADRAO_MIN : Number(resto[indice + 1]);
  if (acao === 'pegar') pegarTrava(pasta, trava, Number(fase), minutos * 60000);
  else soltarTrava(pasta, trava, Number(fase));
  process.stdout.write(`${acao === 'pegar' ? 'peguei' : 'soltei'} ${trava} (fase ${fase})\n`);
  return 0;
}

try {
  process.exitCode = principal(process.argv.slice(2));
} catch (erro) {
  process.stderr.write(`${erro.message}\n`);
  process.exitCode = 1;
}
