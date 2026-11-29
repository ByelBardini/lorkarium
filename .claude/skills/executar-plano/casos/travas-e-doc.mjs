// Trava entre sessões, doc da skill e template do /planejamento.
import fs from 'node:fs';
import path from 'node:path';
import { USO, analisar } from '../driver.mjs';
import { nomeDaPasta, pegarTrava, soltarTrava } from '../lib/travas.mjs';
import { AQUI, erroDe, pastaTemporaria } from './apoio.mjs';

export const TRAVAS = [
  [
    'nome da pasta da trava de doc',
    () => nomeDaPasta('doc:docs/context/board.md'),
    'doc-docs__context__board.md',
  ],
  ['trava de migração', () => nomeDaPasta('migracao'), 'migracao'],
  [
    'a segunda fase não pega a trava ocupada e cita quem a segura',
    () => {
      const pasta = pastaTemporaria();
      pegarTrava(pasta, 'migracao', 2, 0);
      return erroDe(() => pegarTrava(pasta, 'migracao', 3, 0));
    },
    'trava migracao segura pela fase 2 há 0 min; esperado que ela solte (fase 3 desistiu depois de 0 s)',
  ],
  [
    'soltar e pegar de novo',
    () => {
      const pasta = pastaTemporaria();
      pegarTrava(pasta, 'migracao', 2, 0);
      soltarTrava(pasta, 'migracao', 2);
      pegarTrava(pasta, 'migracao', 3, 0);
      return fs.readFileSync(path.join(pasta, 'travas', 'migracao', 'dono'), 'utf8');
    },
    '3',
  ],
  [
    'só o dono solta',
    () => {
      const pasta = pastaTemporaria();
      pegarTrava(pasta, 'doc:AGENTS.md', 2, 0);
      return erroDe(() => soltarTrava(pasta, 'doc:AGENTS.md', 5));
    },
    'trava doc:AGENTS.md é da fase 2; esperado que a fase 5 solte só as suas',
  ],
];

const opcoesCitadas = () => {
  const linhas = fs.readFileSync(path.join(AQUI, 'SKILL.md'), 'utf8').split('\n');
  const doDriver = linhas.filter((linha) => linha.includes('driver.mjs'));
  return [...new Set(doDriver.flatMap((linha) => linha.match(/--[a-z]+/g) ?? []))];
};

// A doc da skill não apodrece: o que ela manda rodar existe no driver.
export const DOC = [
  [
    'toda opção do driver citada no SKILL.md existe no USO',
    () => opcoesCitadas().filter((opcao) => !USO.includes(`${opcao} `)),
    [],
  ],
  [
    'o SKILL.md cita as opções que o orquestrador usa',
    () => ['--json', '--brief', '--teto'].map((opcao) => opcoesCitadas().includes(opcao)),
    [true, true, true],
  ],
];

// O template do /planejamento é a fonte dos planos novos: lido direto do
// comando, sem cópia na fixture que possa divergir.
const templateDoPlanejamento = () => {
  const comando = fs.readFileSync(
    path.join(AQUI, '..', '..', 'commands', 'planejamento.md'),
    'utf8',
  );
  const template = comando
    .replaceAll('\r\n', '\n')
    .split('## Template do plano')[1]
    .split('```markdown\n')[1]
    .split('\n```\n')[0];
  const arquivo = path.join(pastaTemporaria(), 'template.md');
  fs.writeFileSync(arquivo, template);
  return analisar(arquivo, {});
};

export const TEMPLATE = [
  [
    'a fase do template declara a dependência',
    () => {
      const primeira = templateDoPlanejamento().fases[0];
      return [primeira.dependenciaDeclarada, primeira.origemDaDependencia];
    },
    [[], 'declarada'],
  ],
  [
    'o template é lido sem achado de erro',
    () =>
      templateDoPlanejamento()
        .achados.filter((item) => item.severidade === 'erro')
        .map((item) => item.regra),
    [],
  ],
];
