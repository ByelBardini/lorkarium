// O brief da sessão de uma fase: tudo o que ela precisa para trabalhar sem ter
// visto o chat do orquestrador. O texto da fase vai copiado do plano, sem
// reescrever; o resto é o que muda quando várias sessões dividem o checkout.
import path from 'node:path';

const TRAVA = 'node .claude/skills/executar-plano/trava.mjs';

const INTERFACE = 'docs/context/client/interface.md';

/**
 * Pasta de travas e notas da execução de um plano (dentro de docs/plans, fora do git):
 * a `.execucao/` mora dentro do plano em pasta, e ao lado do arquivo único.
 * Example: pastaDaExecucao('docs/plans/2026-11-26-tokens-salvos.md') // 'docs/plans/.execucao/2026-11-26-tokens-salvos'
 */
export function pastaDaExecucao(plano) {
  if (!plano.endsWith('.md')) return path.posix.join(plano, '.execucao');
  return path.posix.join(path.posix.dirname(plano), '.execucao', path.posix.basename(plano, '.md'));
}

/**
 * Monta o brief da fase `numero` a partir do resultado do driver.
 * Example: montarBrief(analisar('docs/plans/x.md', {}), 2)
 */
export function montarBrief(resultado, numero) {
  const fase = resultado.fases.find((item) => item.numero === numero);
  if (!fase) throw new Error(`fase ${numero} não existe; esperado ${faixaDe(resultado.fases)}`);
  const pasta = pastaDaExecucao(resultado.plano);
  const onda = resultado.ondas.find((item) => item.includes(numero)) ?? [numero];
  return [
    abertura(resultado.plano, fase, onda),
    ...secoesDaFase(resultado, fase),
    secao('Seus arquivos', listaDeDono(fase)),
    secao('Arquivos de outra sessão', listaDeOutras(resultado.fases, fase, onda)),
    secao('Travas', travas(pasta, fase)),
    fase.portas ? secao('Portas', portas(fase)) : null,
    secao('Regras desta execução', regras(fase)),
    secao('Relatório', relatorio(pasta, fase)),
  ]
    .filter((parte) => parte !== null)
    .join('\n\n');
}

// Arquivo único: a fase vai copiada. Pasta: a sessão lê o arquivo dela e o
// README, e o brief soma as decisões e, em fase de client, as telas.
function secoesDaFase(resultado, fase) {
  if (!resultado.pasta) return [secao('A fase, como está no plano', fase.texto)];
  const { readme, decisoes, telas } = resultado.pasta;
  const leia = `Leia \`${fase.arquivoDaFase}\` (objetivo, **Depende de:**, **Arquivos:** e os passos) e \`${readme}\` (contexto, o que é reaproveitado, o que fica fora). Os arquivos das outras fases não são seus: não precisa abri-los.`;
  const deClient = fase.arquivos.some((caminho) => caminho.startsWith('client/'));
  return [
    secao('A fase', leia),
    decisoes ? secao('Decisões', decisoes) : null,
    deClient ? secao('Telas', secaoDeTelas(telas)) : null,
  ];
}

function secaoDeTelas(telas) {
  const mockups = telas ?? 'O README não tem mockup para este plano.';
  return `${mockups}\n\nAntes de mexer em tela, leia \`${INTERFACE}\`: os princípios de interface valem para toda tela desta fase.`;
}

function faixaDe(fases) {
  const numeros = fases.map((item) => item.numero);
  return `${Math.min(...numeros)}–${Math.max(...numeros)}`;
}

function secao(titulo, corpo) {
  return `## ${titulo}\n\n${corpo}`;
}

function abertura(plano, fase, onda) {
  const juntas = onda.filter((numero) => numero !== fase.numero);
  const quem =
    juntas.length === 1 ? `a fase ${juntas[0]} roda` : `as fases ${juntas.join(', ')} rodam`;
  const companhia =
    juntas.length === 0
      ? 'Nesta onda você roda sozinha'
      : `Nesta onda, ${quem} ao mesmo tempo que você, no mesmo checkout e na mesma branch`;
  return `# Fase ${fase.numero} — ${fase.titulo}\n\nVocê é a sessão da fase ${fase.numero} de \`${plano}\`, aberta pelo /executar-plano. ${companhia}. Leia o AGENTS.md e o CLAUDE.md antes de tudo, como em qualquer tarefa.`;
}

function listaDeDono(fase) {
  const meus = [...fase.arquivos, ...fase.specs].map((caminho) => `- \`${caminho}\``);
  const incompletos = fase.imprecisos.map(
    (caminho) => `- \`${caminho}\` (o plano não diz a pasta: ache o arquivo antes de editar)`,
  );
  const linhas = [...meus, ...incompletos];
  if (linhas.length === 0)
    return '- nenhum: esta fase só lê e confere; não edite arquivo de produção';
  return linhas.join('\n');
}

function listaDeOutras(fases, fase, onda) {
  const outras = fases.filter((item) => item.numero !== fase.numero && onda.includes(item.numero));
  const linhas = outras.flatMap((outra) =>
    [...outra.arquivos, ...outra.specs].map((caminho) => `- \`${caminho}\` (fase ${outra.numero})`),
  );
  const aviso =
    'Não edite estes arquivos nem rode mutação neles. Precisou mexer num arquivo que não está em nenhuma das duas listas? Pode, mas registre no relatório.';
  return `${linhas.length === 0 ? '- nenhum nesta onda' : linhas.join('\n')}\n\n${aviso}`;
}

function travas(pasta, fase) {
  const intro = `Pasta da execução: \`${pasta}\`. Pegue com \`${TRAVA} pegar ${pasta} <trava> ${fase.numero}\` (espera até 15 min) e solte com \`${TRAVA} soltar ${pasta} <trava> ${fase.numero}\`, sempre, mesmo se der erro no meio.`;
  const linhas = fase.travas.map((trava) => linhaDaTrava(pasta, trava, fase.numero));
  return `${intro}\n\n${linhas.length === 0 ? '- nenhuma' : linhas.join('\n')}`;
}

function linhaDaTrava(pasta, trava, numero) {
  const pegar = `\`${TRAVA} pegar ${pasta} ${trava} ${numero}\``;
  if (trava === 'migracao') {
    return `- ${pegar} antes de editar o \`*.po.ts\`; solte só depois do \`pnpm db:generate\` e de conferir que o SQL gerado traz só a sua mudança e que o número dele não repete o de outra migração`;
  }
  return `- ${pegar} em volta de cada edição de \`${trava.replace(/^doc:/, '')}\`: pegue, releia o doc (outra sessão pode ter mudado), edite e solte`;
}

function portas(fase) {
  return [
    `- Postgres descartável: \`${fase.portas.postgres}\``,
    `- S3 descartável: \`${fase.portas.s3}\``,
    '',
    `Suba os dois pela receita do \`/testar\`, com os nomes \`lorkarium-exec-fase-${fase.numero}-pg\` e \`lorkarium-exec-fase-${fase.numero}-s3\`, nunca o 5432 do \`pnpm db:up\` nem o 5434; derrube-os no fim.`,
  ].join('\n');
}

function regras(fase) {
  return [
    '- TDD como a fase manda: o passo 1 é pelo `/testar` (ou pelo `/desenvolver-server`), e o teste falha pela razão certa antes da implementação.',
    '- Não commite, não faça push, não troque de branch, não use `git stash` nem `git restore`/`git checkout` de arquivo: as outras sessões estão no mesmo checkout.',
    fase.soNoFim
      ? '- Esta é a fase do fim: rode o e2e com `--workers=1` (o grupo dela, ver `docs/context/ci/e2e.md`). O `pnpm test` inteiro e o `pnpm bench` continuam com o orquestrador.'
      : '- Não rode o `pnpm test` inteiro, o `pnpm test:e2e` nem o `pnpm bench`: o orquestrador roda tudo no portão. Rode só os seus specs com `pnpm exec vitest run <spec>` (no client, com `--maxWorkers=4`).',
    fase.bench
      ? '- O plano pede `pnpm bench` nesta fase: não rode (sob carga ele não mede nada); o orquestrador o roda no portão do fim.'
      : null,
    '- `pnpm typecheck` e `pnpm lint`: erro em arquivo que não é seu é de outra sessão no meio da edição. Filtre, não conserte, e siga.',
    '- Prova de que o teste morde (mutação do `/testar`): faça o backup imediatamente antes de cada mutação e restaure logo depois, só em arquivo seu.',
    '- Correção que falha duas vezes: pare e registre no relatório o que tentou e a saída crua do erro.',
  ]
    .filter((linha) => linha !== null)
    .join('\n');
}

function relatorio(pasta, fase) {
  return `O último passo é escrever \`${pasta}/notas/fase-${fase.numero}.md\` com: o que entregou (caminhos), os specs verdes (o comando que rodou), os arquivos que editou fora da lista, os desvios do plano (e por quê) e as pendências. Depois, encerre a sessão.`;
}
