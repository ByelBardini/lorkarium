// Brief da sessão de cada fase.
import { brief, erroDe } from './apoio.mjs';

const secoes = (texto) => [...texto.matchAll(/^## (.+)$/gm)].map((item) => item[1]);
const linhasDaSecao = (texto, titulo) =>
  (texto.split(`## ${titulo}\n`)[1] ?? '')
    .split('\n## ')[0]
    .split('\n')
    .filter((linha) => linha.startsWith('- '));
const EXECUCAO = 'fixtures/planos/.execucao/em-paralelo';

export const BRIEF = [
  [
    'seções na ordem; sem portas para quem não tem integração',
    () => [secoes(brief('em-paralelo', 2)), secoes(brief('em-paralelo', 3))],
    [
      [
        'A fase, como está no plano',
        'Seus arquivos',
        'Arquivos de outra sessão',
        'Travas',
        'Portas',
        'Regras desta execução',
        'Relatório',
      ],
      [
        'A fase, como está no plano',
        'Seus arquivos',
        'Arquivos de outra sessão',
        'Travas',
        'Regras desta execução',
        'Relatório',
      ],
    ],
  ],
  [
    'a abertura diz quem roda junto, no singular e no plural',
    () => [
      brief('em-paralelo', 2).includes('Nesta onda, a fase 3 roda ao mesmo tempo que você'),
      brief('largo', 1).includes('Nesta onda, as fases 2, 3, 4 rodam ao mesmo tempo que você'),
      brief('em-paralelo', 1).includes('Nesta onda você roda sozinha'),
    ],
    [true, true, true],
  ],
  [
    'o texto da fase vem copiado do plano',
    () =>
      brief('em-paralelo', 2).includes(
        '3. Implementar `server/src/modules/notes/notes.service.ts`\n4. Rodar e ver passar',
      ),
    true,
  ],
  [
    'seus arquivos: código e specs da fase',
    () => linhasDaSecao(brief('em-paralelo', 2), 'Seus arquivos'),
    ['- `server/src/modules/notes/notes.service.ts`', '- `server/test/integration/notes.spec.ts`'],
  ],
  [
    'caminho impreciso aparece nos seus arquivos, com o aviso de achar a pasta',
    () => linhasDaSecao(brief('impreciso', 2), 'Seus arquivos'),
    [
      '- `server/src/modules/data-export/data-export.mapper.ts`',
      '- `campaign-export.dao.ts` (o plano não diz a pasta: ache o arquivo antes de editar)',
      '- `direct-messages/direct-message.dto.ts` (o plano não diz a pasta: ache o arquivo antes de editar)',
    ],
  ],
  [
    'proibidos: os da outra fase da mesma onda, nunca os seus',
    () => linhasDaSecao(brief('em-paralelo', 2), 'Arquivos de outra sessão'),
    [
      '- `client/src/features/notes/notes-panel.tsx` (fase 3)',
      '- `client/test/features/notes/notes-panel.spec.tsx` (fase 3)',
    ],
  ],
  [
    'travas com o comando de pegar e soltar',
    () => linhasDaSecao(brief('linear', 2), 'Travas').length,
    3,
  ],
  [
    'migração: a trava cobre do PO ao db:generate',
    () =>
      /trava\.mjs pegar \S+ migracao 2`[^\n]*`\*\.po\.ts`[^\n]*`pnpm db:generate`/.test(
        brief('linear', 2),
      ),
    true,
  ],
  ['sem migração, sem trava de migração', () => brief('linear', 1).includes(' migracao '), false],
  [
    'portas da fase',
    () => linhasDaSecao(brief('em-paralelo', 2), 'Portas'),
    ['- Postgres descartável: `5472`', '- S3 descartável: `8372`'],
  ],
  [
    'relatório na pasta da execução',
    () => brief('em-paralelo', 2).includes(`${EXECUCAO}/notas/fase-2.md\``),
    true,
  ],
  [
    'regras fixas: não commitar, não rodar a suíte inteira, mutação com backup na hora',
    () =>
      ['Não commite', '`pnpm test` inteiro', 'backup imediatamente antes'].map((trecho) =>
        brief('em-paralelo', 2).includes(trecho),
      ),
    [true, true, true],
  ],
  [
    'a fase do fim roda o e2e com um worker, e só ela',
    () => [
      brief('em-paralelo', 4).includes('--workers=1'),
      brief('em-paralelo', 2).includes('--workers=1'),
    ],
    [true, false],
  ],
  [
    'fase inexistente recusa citando a faixa',
    () => erroDe(() => brief('em-paralelo', 9)),
    'fase 9 não existe; esperado 1–4',
  ],
];
