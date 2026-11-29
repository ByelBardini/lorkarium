#!/usr/bin/env node
// Roda o driver sobre os planos de mentira de fixtures/planos/ e confere cada
// leitura, cada onda e cada brief contra o valor escrito à mão.
// Uso: node .claude/skills/executar-plano/autoteste.mjs
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { isDeepStrictEqual } from 'node:util';
import { AQUI, pastasTemporarias } from './casos/apoio.mjs';
import { BRIEF } from './casos/brief.mjs';
import { LEITURA } from './casos/leitura.mjs';
import { ONDAS } from './casos/ondas.mjs';
import { PASTA } from './casos/pasta-do-plano.mjs';
import { DOC, TEMPLATE, TRAVAS } from './casos/travas-e-doc.mjs';

const CASOS = [...LEITURA, ...ONDAS, ...BRIEF, ...PASTA, ...TRAVAS, ...DOC, ...TEMPLATE];

function conferir([descricao, obter, esperado]) {
  let obtido;
  try {
    obtido = obter();
  } catch (erro) {
    return [`${descricao}: lançou ${erro.message}`];
  }
  if (isDeepStrictEqual(obtido, esperado)) return [];
  return [
    `${descricao}:\n  esperado ${JSON.stringify(esperado)}\n  veio     ${JSON.stringify(obtido)}`,
  ];
}

function principal() {
  const falhas = CASOS.flatMap(conferir);
  for (const pasta of pastasTemporarias) fs.rmSync(pasta, { recursive: true, force: true });
  if (falhas.length > 0) {
    process.stderr.write(
      `${falhas.join('\n')}\n${falhas.length} de ${CASOS.length} casos falharam\n`,
    );
    return 1;
  }
  const fixtures = fs.readdirSync(path.join(AQUI, 'fixtures', 'planos')).length;
  process.stdout.write(`autoteste ok: ${CASOS.length} casos sobre ${fixtures} planos de mentira\n`);
  return 0;
}

process.exitCode = principal();
