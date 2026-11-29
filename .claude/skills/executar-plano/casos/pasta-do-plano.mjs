// Plano em pasta: README com o índice `## Fases` e um arquivo por fase. Dá as
// mesmas fases e ondas do arquivo único equivalente e acusa a pasta malformada.
import fs from 'node:fs';
import path from 'node:path';
import { analisar, briefDaFase } from '../driver.mjs';
import { pastaDaExecucao } from '../lib/brief.mjs';
import { AQUI, erroDe, pastaTemporaria, plano } from './apoio.mjs';

const pastaDe = (nome) => path.join(AQUI, 'fixtures', 'planos', 'em-pasta', nome);
const emPasta = (nome) => analisar(pastaDe(nome), {});
const briefEmPasta = (nome, numero) => briefDaFase(pastaDe(nome), numero, {});
const comBarras = (caminho) => caminho.split(path.sep).join('/');
const regrasDe = (nome) =>
  emPasta(nome).achados.map((item) => `${item.severidade} ${item.regra}: ${item.mensagem}`);
const secoes = (texto) => [...texto.matchAll(/^## (.+)$/gm)].map((item) => item[1]);
const secaoDe = (texto, titulo) =>
  (texto.split(`## ${titulo}\n\n`)[1] ?? '').split('\n## ')[0].trim();
const repartidas = (resultado) => ({
  fases: resultado.fases.map((item) => [item.numero, item.arquivos, item.specs, item.dependeDe]),
  ondas: resultado.ondas,
});

export const PASTA = [
  [
    'feliz: a pasta dá as mesmas fases, dependências e ondas do arquivo único',
    () => repartidas(emPasta('ok')),
    repartidas(plano('linear')),
  ],
  ['o status vem do README', () => emPasta('ok').status, 'aguardando aprovação'],
  [
    'cada fase sabe o arquivo dela, pelo caminho a partir da pasta',
    () => emPasta('ok').fases.map((item) => item.arquivoDaFase.split('/em-pasta/')[1]),
    ['ok/fase-01-contracts-marcador.md', 'ok/fase-02-server-dao.md', 'ok/fase-03-e2e-marcador.md'],
  ],
  ['a pasta bem formada não tem achado', () => regrasDe('ok'), []],
  [
    'erro: linha do índice sem arquivo, com o nome dele',
    () => regrasDe('sem-arquivo'),
    [
      'erro indice-sem-arquivo: a linha "Fase 3 — X" do índice aponta para fase-03-x.md, que não existe na pasta; esperado um fase-NN-<área>-<slug>.md ao lado do README',
    ],
  ],
  [
    'erro: arquivo de fase fora do índice',
    () => regrasDe('fora-do-indice'),
    [
      'erro fase-fora-do-indice: fase-04-y.md está na pasta, mas não no ## Fases do README; esperado uma linha "- [Fase N — <título>](fase-04-y.md)"',
    ],
  ],
  [
    'borda: índice e arquivo divergem na dependência; vale o do arquivo',
    () => [regrasDe('divergente'), emPasta('divergente').fases[1].dependeDe],
    [
      [
        'aviso indice-divergente: fase 2: o índice diz "Depende de: 1" e fase-02-b.md diz "nenhuma"; vale o do arquivo',
      ],
      [],
    ],
  ],
  [
    'pasta sem README recusa citando o caminho',
    () => {
      const pasta = pastaTemporaria();
      return erroDe(() => analisar(pasta, {})).replace(comBarras(pasta), '<pasta>');
    },
    '<pasta> não tem README.md; esperado docs/plans/<data>-<slug>/README.md com o índice ## Fases',
  ],
  [
    'README sem índice vira plano-sem-fases',
    () => {
      const pasta = pastaTemporaria();
      fs.writeFileSync(path.join(pasta, 'README.md'), '> **Status:** aguardando aprovação\n');
      return analisar(pasta, {}).achados.map((item) => item.regra);
    },
    ['plano-sem-fases'],
  ],
  [
    'a execução de uma pasta mora dentro dela',
    () => [
      pastaDaExecucao('docs/plans/2026-12-01-diario'),
      pastaDaExecucao('docs/plans/2026-12-01-diario/'),
      pastaDaExecucao('docs/plans/2026-11-26-tokens-salvos.md'),
    ],
    [
      'docs/plans/2026-12-01-diario/.execucao',
      'docs/plans/2026-12-01-diario/.execucao',
      'docs/plans/.execucao/2026-11-26-tokens-salvos',
    ],
  ],
  [
    'brief de pasta: aponta para o arquivo da fase e soma Decisões; Telas só com client/',
    () => [secoes(briefEmPasta('ok', 2)), secoes(briefEmPasta('ok', 3)).includes('Telas')],
    [
      [
        'A fase',
        'Decisões',
        'Seus arquivos',
        'Arquivos de outra sessão',
        'Travas',
        'Portas',
        'Regras desta execução',
        'Relatório',
      ],
      true,
    ],
  ],
  [
    'brief de pasta: cita o arquivo da fase e o README pelo caminho, sem copiar os passos',
    () => {
      const texto = secaoDe(briefEmPasta('ok', 2), 'A fase');
      return [
        texto.includes('/em-pasta/ok/fase-02-server-dao.md`'),
        texto.includes('/em-pasta/ok/README.md`'),
        briefEmPasta('ok', 2).includes('Implementar pelo `/desenvolver-server`'),
      ];
    },
    [true, true, false],
  ],
  [
    'brief de pasta: a tabela de decisões vem do README',
    () => secaoDe(briefEmPasta('ok', 2), 'Decisões').split('\n').at(-1),
    '| Onde mora o marcador | Tabela própria | O marcador vive mais que a sessão |',
  ],
  [
    'brief de pasta: Telas traz o link do README e manda ler o interface.md',
    () => {
      const texto = secaoDe(briefEmPasta('ok', 3), 'Telas');
      return [
        texto.includes('https://claude.ai/code/artifact/marcador-de-alvo'),
        texto.includes('leia `docs/context/client/interface.md`'),
      ];
    },
    [true, true],
  ],
  [
    'brief de pasta: fase de client sem Telas no README ainda manda ler o interface.md',
    () =>
      secaoDe(briefEmPasta('divergente', 2), 'Telas').includes(
        'leia `docs/context/client/interface.md`',
      ),
    true,
  ],
  [
    'brief de pasta: relatório na .execucao dentro da pasta',
    () => briefEmPasta('ok', 2).includes('/em-pasta/ok/.execucao/notas/fase-2.md`'),
    true,
  ],
];
