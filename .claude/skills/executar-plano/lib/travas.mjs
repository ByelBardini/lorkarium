// Trava entre sessões do mesmo checkout: `mkdir` é atômico no NTFS e no ext4,
// então quem cria a pasta é o dono. Dentro dela, o arquivo `dono` guarda o
// número da fase, para a espera citar quem segura e só o dono soltar.
import fs from 'node:fs';
import path from 'node:path';

const INTERVALO_MS = 2000;

/**
 * Nome da pasta de uma trava ("doc:docs/context/x.md" → "doc-docs__context__x.md").
 * Example: nomeDaPasta('migracao') // 'migracao'
 */
export function nomeDaPasta(trava) {
  return trava.replace(/^doc:/, 'doc-').replaceAll('/', '__');
}

function pastaDa(pastaDaExecucao, trava) {
  return path.join(pastaDaExecucao, 'travas', nomeDaPasta(trava));
}

/**
 * Pega a trava ou espera até `esperaMs`; lança citando quem a segura.
 * Example: pegarTrava('docs/plans/.execucao/x', 'migracao', 2, 600000)
 */
export function pegarTrava(pastaDaExecucao, trava, fase, esperaMs) {
  const pasta = pastaDa(pastaDaExecucao, trava);
  fs.mkdirSync(path.dirname(pasta), { recursive: true });
  const limite = Date.now() + esperaMs;
  while (!tentarCriar(pasta, fase)) {
    if (Date.now() >= limite) throw new Error(mensagemDeOcupada(pasta, trava, fase, esperaMs));
    dormir(Math.min(INTERVALO_MS, Math.max(limite - Date.now(), 0)));
  }
}

function tentarCriar(pasta, fase) {
  try {
    fs.mkdirSync(pasta);
  } catch (erro) {
    if (erro.code === 'EEXIST') return false;
    throw erro;
  }
  fs.writeFileSync(path.join(pasta, 'dono'), String(fase));
  return true;
}

function mensagemDeOcupada(pasta, trava, fase, esperaMs) {
  // O mtime do NTFS pode sair alguns ms à frente do relógio do processo.
  const minutos = Math.max(0, Math.floor((Date.now() - fs.statSync(pasta).mtimeMs) / 60000));
  return `trava ${trava} segura pela fase ${donoDa(pasta)} há ${minutos} min; esperado que ela solte (fase ${fase} desistiu depois de ${Math.round(esperaMs / 1000)} s)`;
}

function donoDa(pasta) {
  try {
    return fs.readFileSync(path.join(pasta, 'dono'), 'utf8');
  } catch {
    return '?';
  }
}

function dormir(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

/**
 * Solta a trava; recusa se ela for de outra fase.
 * Example: soltarTrava('docs/plans/.execucao/x', 'migracao', 2)
 */
export function soltarTrava(pastaDaExecucao, trava, fase) {
  const pasta = pastaDa(pastaDaExecucao, trava);
  if (!fs.existsSync(pasta)) return;
  const dono = donoDa(pasta);
  if (dono !== String(fase)) {
    throw new Error(
      `trava ${trava} é da fase ${dono}; esperado que a fase ${fase} solte só as suas`,
    );
  }
  fs.rmSync(pasta, { recursive: true, force: true });
}
