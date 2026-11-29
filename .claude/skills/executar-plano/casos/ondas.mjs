// Grafo e ondas: dependência declarada e inferida, disputa, teto, ciclo, portas.
import { analisar } from '../driver.mjs';
import { caminhoDe, erroDe, fase, plano, regras } from './apoio.mjs';

const dependencias = (nome) =>
  plano(nome).fases.map((item) => [item.numero, item.dependeDe, item.origemDaDependencia]);

export const ONDAS = [
  [
    'contracts antes, server e client juntos, e2e no fim',
    () => plano('em-paralelo').ondas,
    [[1], [2, 3], [4]],
  ],
  [
    'quem toca contracts é dependência dos outros workspaces; o fim depende de todos',
    () => dependencias('em-paralelo'),
    [
      [1, [], 'inferida'],
      [2, [1], 'inferida'],
      [3, [1], 'inferida'],
      [4, [1, 2, 3], 'inferida'],
    ],
  ],
  [
    'doc em comum não serializa; a fase sem arquivo espera as declaradas',
    () => plano('declarado').ondas,
    [[1, 2], [3]],
  ],
  [
    'doc em comum vira trava das duas fases',
    () => [fase('declarado', 1).travas, fase('declarado', 2).travas],
    [
      ['doc:docs/context/game-core.md'],
      ['doc:docs/context/game-core.md', 'doc:docs/context/client.md'],
    ],
  ],
  [
    'migração vira trava',
    () => fase('linear', 2).travas,
    ['migracao', 'doc:docs/context/board.md', 'doc:AGENTS.md'],
  ],
  [
    'arquivo em comum serializa, mesmo declarado independente',
    () => plano('conflito').ondas,
    [
      [1, 3],
      [2, 4],
    ],
  ],
  [
    'a dependência pelo arquivo comum vale por cima da declaração',
    () => dependencias('conflito'),
    [
      [1, [], 'inferida'],
      [2, [1], 'inferida'],
      [3, [], 'inferida'],
      [4, [3], 'declarada'],
    ],
  ],
  [
    'declaração contrariada por arquivo comum vira aviso',
    () => regras('conflito'),
    [
      'arquivo-disputado: fase 4 se declara independente da fase 3, mas as duas tocam client/src/features/c/c.tsx; a 4 espera a 3',
    ],
  ],
  [
    'fase sem arquivo espera as anteriores e segura as seguintes',
    () => dependencias('barreira'),
    [
      [1, [], 'inferida'],
      [2, [1], 'inferida'],
      [3, [1, 2], 'inferida'],
    ],
  ],
  [
    'pasta declarada cobre o arquivo dentro dela, não a vizinha de nome parecido',
    () => plano('pasta').ondas,
    [
      [1, 3],
      [2, 4],
    ],
  ],
  [
    'a disputa cita o arquivo, não a pasta',
    () => regras('pasta'),
    [
      'arquivo-disputado: fase 2 se declara independente da fase 1, mas as duas tocam client/src/features/notes/notes-panel.tsx; a 2 espera a 1',
      'arquivo-disputado: fase 4 se declara independente da fase 3, mas as duas tocam client/src/features/notes-archive/archive.tsx; a 4 espera a 3',
    ],
  ],
  [
    'arquivo em comum com quem já espera por outra fase não é disputa',
    () => [dependencias('transitivo'), regras('transitivo')],
    [
      [
        [1, [], 'declarada'],
        [2, [1], 'declarada'],
        [3, [2], 'declarada'],
      ],
      [],
    ],
  ],
  [
    'mesmo workspace serializa; outro workspace segue em paralelo',
    () => dependencias('mesmo-workspace'),
    [
      [1, [], 'inferida'],
      [2, [1], 'inferida'],
      [3, [], 'inferida'],
    ],
  ],
  [
    'pasta com ponto é caminho; ../ não é',
    () => fase('impreciso', 1).arquivos,
    ['.claude/skills/notes/driver.mjs'],
  ],
  [
    'nome sem a raiz vira impreciso, não arquivo de dono',
    () => [fase('impreciso', 2).arquivos, fase('impreciso', 2).imprecisos],
    [
      ['server/src/modules/data-export/data-export.mapper.ts'],
      ['campaign-export.dao.ts', 'direct-messages/direct-message.dto.ts'],
    ],
  ],
  [
    'fase com caminho impreciso roda sozinha, mesmo tendo caminho certo também',
    () => plano('impreciso').ondas,
    [[1], [2], [3]],
  ],
  [
    'caminho impreciso vira aviso no lugar de fase-sem-arquivos',
    () => regras('impreciso'),
    [
      'caminho-impreciso: fase 2 cita `campaign-export.dao.ts`, `direct-messages/direct-message.dto.ts` sem o caminho a partir da raiz; ela roda sozinha até o plano declarar **Arquivos:**',
    ],
  ],
  [
    'teto padrão é 4',
    () => plano('largo').ondas,
    [
      [1, 2, 3, 4],
      [5, 6],
    ],
  ],
  [
    'teto informado corta a onda',
    () => analisar(caminhoDe('largo'), { teto: 2 }).ondas,
    [
      [1, 2],
      [3, 4],
      [5, 6],
    ],
  ],
  [
    'teto 0 recusa',
    () => erroDe(() => analisar(caminhoDe('largo'), { teto: 0 })),
    '--teto 0; esperado inteiro ≥ 1',
  ],
  ['ciclo não gera onda', () => plano('ciclo').ondas, []],
  [
    'ciclo e dependência inexistente viram erro',
    () => regras('ciclo'),
    [
      'dependencia-inexistente: fase 3 depende da fase 9, que não existe; esperado uma de 1, 2, 3',
      'ciclo-de-dependencia: as fases 1, 2 dependem umas das outras em ciclo',
    ],
  ],
  [
    'porta própria só para quem tem integração, fora das do dev e do e2e',
    () => plano('em-paralelo').fases.map((item) => item.portas),
    [null, { postgres: 5472, s3: 8372 }, null, null],
  ],
];
