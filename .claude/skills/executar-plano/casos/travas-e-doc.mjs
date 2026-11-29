// Trava entre sessões, doc da skill e modelo da skill planejar.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { USO, analisar, briefDaFase } from '../driver.mjs';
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

const linhasDaSkill = () => fs.readFileSync(path.join(AQUI, 'SKILL.md'), 'utf8').split('\n');

// Cada driver responde pelas suas opções: o portão também cita o do /refatorar.
const opcoesCitadas = (skill) => {
  const doDriver = linhasDaSkill().filter((linha) => linha.includes(`${skill}/driver.mjs`));
  return [...new Set(doDriver.flatMap((linha) => linha.match(/--[a-z]+/g) ?? []))];
};

const DRIVER_DO_REFATORAR = path.join(AQUI, '..', 'refatorar', 'driver.mjs');
const usoDoRefatorar = () =>
  execFileSync(process.execPath, [DRIVER_DO_REFATORAR, '--ajuda'], { encoding: 'utf8' });

// A doc da skill não apodrece: o que ela manda rodar existe no driver.
export const DOC = [
  [
    'toda opção do driver citada no SKILL.md existe no USO',
    () => opcoesCitadas('executar-plano').filter((opcao) => !USO.includes(`${opcao} `)),
    [],
  ],
  [
    'o SKILL.md cita as opções que o orquestrador usa',
    () =>
      ['--json', '--brief', '--teto'].map((opcao) =>
        opcoesCitadas('executar-plano').includes(opcao),
      ),
    [true, true, true],
  ],
  [
    'toda opção do driver do /refatorar citada no SKILL.md existe no USO dele',
    () => {
      const uso = usoDoRefatorar();
      return opcoesCitadas('refatorar').filter((opcao) => !uso.includes(`${opcao} `));
    },
    [],
  ],
  [
    'o portão roda a lente de interface só com aviso e erro',
    () =>
      linhasDaSkill().filter((linha) =>
        linha.includes('refatorar/driver.mjs <pasta> --so interface --min aviso'),
      ).length,
    2,
  ],
];

// O modelo da skill planejar é a fonte dos planos novos: lido direto da pasta
// dela, sem cópia na fixture que possa divergir.
const MODELO = path.join(AQUI, '..', 'planejar', 'modelo');
const modeloDoPlanejar = () => analisar(MODELO, {});
const secoesDoBrief = (numero) =>
  [...briefDaFase(MODELO, numero, {}).matchAll(/^## (.+)$/gm)].map((item) => item[1]);

export const TEMPLATE = [
  [
    'a primeira fase do modelo declara a dependência',
    () => {
      const primeira = modeloDoPlanejar().fases[0];
      return [primeira.dependenciaDeclarada, primeira.origemDaDependencia];
    },
    [[], 'declarada'],
  ],
  [
    'toda fase do modelo declara a dependência',
    () => modeloDoPlanejar().fases.map((item) => item.origemDaDependencia),
    ['declarada', 'declarada'],
  ],
  [
    'o modelo é lido sem nenhum achado',
    () => modeloDoPlanejar().achados.map((item) => `${item.regra}: ${item.mensagem}`),
    [],
  ],
  [
    'o brief da fase de client do modelo traz Telas; o da de contracts, não',
    () => [secoesDoBrief(2).includes('Telas'), secoesDoBrief(1).includes('Telas')],
    [true, false],
  ],
];
