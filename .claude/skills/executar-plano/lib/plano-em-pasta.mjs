// Plano em pasta: `README.md` com o status e o índice `## Fases`, e um
// `fase-NN-<área>-<slug>.md` por fase. O índice dá a ordem; o arquivo dá os
// arquivos de dono e a dependência, porque é ele que a sessão da fase lê.
import fs from 'node:fs';
import path from 'node:path';
import { achado } from '../../refatorar/lib/achados.mjs';
import {
  camposDoArquivo,
  lerFaseDoArquivo,
  lerIndice,
  lerStatus,
  secaoDoMarkdown,
} from './leitura-do-plano.mjs';

const ARQUIVO_DE_FASE = /^fase-\d+.*\.md$/;
export const SEM_FASES_NA_PASTA =
  'nenhuma linha "- [Fase N — <título>](fase-NN-<área>-<slug>.md)" no ## Fases do README';

/**
 * Lê a pasta `pasta` (no repo, `plano`): status, fases na ordem do índice, achados e o que o brief cita do README.
 * Example: lerPlanoEmPasta('docs/plans/2026-12-01-diario', 'docs/plans/2026-12-01-diario').fases[0].arquivoDaFase
 */
export function lerPlanoEmPasta(pasta, plano) {
  const texto = lerReadme(pasta, plano);
  const indice = lerIndice(texto);
  const ficha = { relativoAoRepo: `${plano}/README.md` };
  const presentes = indice.filter((linha) => fs.existsSync(path.join(pasta, linha.arquivo)));
  const lidas = presentes.map((linha) => lerLinha(pasta, plano, linha));
  return {
    status: lerStatus(texto),
    fases: lidas.map((item) => item.fase),
    achados: [
      ...semArquivo(indice, presentes, ficha),
      ...foraDoIndice(pasta, indice, ficha),
      ...lidas.flatMap((item) => item.divergencias.map((mensagem) => aviso(ficha, mensagem))),
    ],
    pasta: {
      readme: `${plano}/README.md`,
      decisoes: secaoDoMarkdown(texto, 'Decisões'),
      telas: secaoDoMarkdown(texto, 'Telas'),
    },
  };
}

function lerReadme(pasta, plano) {
  const readme = path.join(pasta, 'README.md');
  if (fs.existsSync(readme)) return fs.readFileSync(readme, 'utf8');
  throw new Error(
    `${plano} não tem README.md; esperado docs/plans/<data>-<slug>/README.md com o índice ## Fases`,
  );
}

function lerLinha(pasta, plano, linha) {
  const texto = fs.readFileSync(path.join(pasta, linha.arquivo), 'utf8');
  const fase = { ...lerFaseDoArquivo(texto, linha), arquivoDaFase: `${plano}/${linha.arquivo}` };
  return { fase, divergencias: divergenciasDe(linha, fase, camposDoArquivo(texto)) };
}

function semArquivo(indice, presentes, ficha) {
  return indice
    .filter((linha) => !presentes.includes(linha))
    .map((linha) => {
      const mensagem = `a linha "Fase ${linha.numero} — ${linha.titulo}" do índice aponta para ${linha.arquivo}, que não existe na pasta; esperado um fase-NN-<área>-<slug>.md ao lado do README`;
      return achado('leitura', 'indice-sem-arquivo', 'erro', ficha, 1, mensagem);
    });
}

function foraDoIndice(pasta, indice, ficha) {
  const citados = new Set(indice.map((linha) => linha.arquivo));
  return fs
    .readdirSync(pasta)
    .filter((nome) => ARQUIVO_DE_FASE.test(nome) && !citados.has(nome))
    .map((nome) => {
      const mensagem = `${nome} está na pasta, mas não no ## Fases do README; esperado uma linha "- [Fase N — <título>](${nome})"`;
      return achado('leitura', 'fase-fora-do-indice', 'erro', ficha, 1, mensagem);
    });
}

// O índice é resumo: só o que ele declara é conferido, e o arquivo ganha.
function divergenciasDe(linha, fase, doArquivo) {
  const campos = [
    ['Depende de', linha.dependeDe, doArquivo.dependeDe],
    ['Arquivos', linha.arquivos, doArquivo.arquivos],
  ];
  return campos
    .filter(([, doIndice, declarado]) => doIndice !== null && !mesmaLista(doIndice, declarado))
    .map(
      ([nome, doIndice, declarado]) =>
        `fase ${fase.numero}: o índice diz "${nome}: ${escrita(doIndice)}" e ${linha.arquivo} diz "${escrita(declarado)}"; vale o do arquivo`,
    );
}

function mesmaLista(uma, outra) {
  if (outra === null) return false;
  const ordenada = (lista) => JSON.stringify([...lista].map(String).sort());
  return ordenada(uma) === ordenada(outra);
}

function escrita(lista) {
  if (lista === null) return 'nada';
  return lista.length === 0 ? 'nenhuma' : lista.join(', ');
}

function aviso(ficha, mensagem) {
  return achado('leitura', 'indice-divergente', 'aviso', ficha, 1, mensagem);
}
