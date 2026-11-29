// Apoio comum dos casos do autoteste: onde estão as fixtures e como ler um
// plano de mentira, uma fase, os achados ou o erro de uma chamada.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analisar, briefDaFase } from '../driver.mjs';

export const AQUI = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

export function caminhoDe(nome) {
  return path.join(AQUI, 'fixtures', 'planos', `${nome}.md`);
}

export function plano(nome) {
  return analisar(caminhoDe(nome), {});
}

export function fase(nome, numero) {
  return plano(nome).fases.find((item) => item.numero === numero);
}

export function regras(nome) {
  return plano(nome).achados.map((item) => `${item.regra}: ${item.mensagem}`);
}

export function erroDe(acao) {
  try {
    acao();
    return 'não lançou';
  } catch (erro) {
    return erro.message;
  }
}

export const brief = (nome, numero) => briefDaFase(caminhoDe(nome), numero, {});

export const pastasTemporarias = [];

export function pastaTemporaria() {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'executar-plano-'));
  pastasTemporarias.push(pasta);
  return pasta;
}
