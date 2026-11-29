// Leitura do plano: fases, arquivos de dono, specs, docs e marcas.
import path from 'node:path';
import { analisar } from '../driver.mjs';
import { AQUI, erroDe, fase, plano, regras } from './apoio.mjs';

// [o que se prova, valor obtido, valor esperado]
export const LEITURA = [
  ['status do plano', () => plano('linear').status, 'aguardando aprovação'],
  [
    'fases na ordem, título sem "Fase N — "',
    () => plano('linear').fases.map((item) => [item.numero, item.titulo]),
    [
      [1, 'Contrato do marcador'],
      [2, 'Tabela e DAO'],
      [3, 'E2E do marcador'],
    ],
  ],
  [
    'specs saem dos passos, sem repetir',
    () => fase('linear', 1).specs,
    ['packages/contracts/test/board/target-mark.dto.spec.ts'],
  ],
  [
    'arquivos saem dos passos entre o primeiro e o último; alvo do /testar e doc citado com "ver" não são de dono',
    () => fase('linear', 1).arquivos,
    ['packages/contracts/src/board/target-mark.dto.ts', 'packages/contracts/src/index.ts'],
  ],
  [
    'docs saem do último passo',
    () => fase('linear', 1).docs,
    ['docs/context/contracts/tabuleiro.md'],
  ],
  [
    'caminho repetido entra uma vez',
    () => fase('linear', 2).arquivos,
    [
      'server/src/modules/target-marks/target-marks.po.ts',
      'server/src/modules/target-marks/target-marks.dao.ts',
      'server/drizzle/0131_target_marks.sql',
      'server/src/database/schema.ts',
    ],
  ],
  [
    'AGENTS.md conta como doc',
    () => fase('linear', 2).docs,
    ['docs/context/board.md', 'AGENTS.md'],
  ],
  ['*.po.ts sozinho liga a migração', () => fase('migracao', 1).migracao, true],
  ['db:generate sozinho liga a migração', () => fase('migracao', 2).migracao, true],
  ['sem PO nem db:generate, sem migração', () => fase('migracao', 3).migracao, false],
  ['spec de unit do server não é integração', () => fase('migracao', 3).integracao, false],
  ['spec em server/test/integration liga a integração', () => fase('linear', 2).integracao, true],
  ['spec de contracts não é integração', () => fase('linear', 1).integracao, false],
  ['spec em e2e/ manda a fase para o fim', () => fase('fim', 1).soNoFim, true],
  ['"e2e" no título manda a fase para o fim', () => fase('fim', 2).soNoFim, true],
  ['fase comum não é do fim', () => fase('linear', 2).soNoFim, false],
  ['pnpm bench liga o bench', () => fase('declarado', 1).bench, true],
  ['sem pnpm bench, sem bench', () => fase('linear', 1).bench, false],
  [
    '**Arquivos:** declarado substitui a extração dos passos',
    () => fase('declarado', 1).arquivos,
    ['packages/game-core/src/note-order.ts', 'packages/game-core/src/index.ts'],
  ],
  [
    'spec declarado vai para specs',
    () => fase('declarado', 1).specs,
    ['packages/game-core/test/note-order.spec.ts'],
  ],
  [
    'pasta declarada entra como prefixo',
    () => fase('declarado', 2).arquivos,
    ['client/src/features/notes/'],
  ],
  ['**Depende de:** nenhuma é lista vazia', () => fase('declarado', 1).dependenciaDeclarada, []],
  ['**Depende de:** com números', () => fase('declarado', 3).dependenciaDeclarada, [1, 2]],
  ['sem **Depende de:**, nada declarado', () => fase('linear', 2).dependenciaDeclarada, null],
  [
    'fase sem caminho vira aviso',
    () => regras('declarado'),
    ['fase-sem-arquivos: fase 3 não tem arquivo de dono; ela roda sozinha, entre as outras'],
  ],
  [
    'plano sem fases vira erro',
    () => regras('sem-fases').filter((linha) => linha.startsWith('plano-sem-fases')),
    [
      `plano-sem-fases: ${path.join(AQUI, 'fixtures', 'planos', 'sem-fases.md').split(path.sep).join('/')} não tem nenhum "### Fase N — <título>"`,
    ],
  ],
  [
    'plano inexistente recusa citando o caminho',
    () => erroDe(() => analisar('docs/plans/nao-existe.md', {})),
    'docs/plans/nao-existe.md não existe; esperado docs/plans/<data>-<slug>.md',
  ],
];
