import { SHEET_CHOICE_RATE } from '@/sheet-sandbox/sheet-bridge-host';
import type { SdkCallDoc } from './sheet-api-reference-content';

const CHOICE_PACE = `Até ${SHEET_CHOICE_RATE.limit} escolhas a cada ${SHEET_CHOICE_RATE.windowMs / 1000} s.`;

/** The reference of `lorkarium.dice.choose` and `lorkarium.dice.custom`: the tab and the editor. */
export const CUSTOM_DICE_SDK_CALLS: readonly SdkCallDoc[] = [
  {
    signature: 'lorkarium.dice.choose(rollId, picks)',
    summary: `Escolhe, de uma vez, a opção de cada face mista de uma rolagem (a face com duas opções, como "Sucesso ou Falha" da Lork). Só quem rolou ou o mestre escolhem, uma vez só, até 5 minutos depois ou até a próxima rolagem de quem rolou; depois disso as mistas não contam. A mesa inteira vê a contagem final no histórico. Não precisa de permissão no manifesto e funciona numa ficha só de leitura. ${CHOICE_PACE}`,
    params: [
      ['rollId', 'o rollId que o dice.roll (ou o dice.tray.roll) devolveu'],
      [
        'picks',
        '[{ part, die, option }]: part é a parte da rolagem (0 no dice.roll), die a posição do dado na parte e option 0 ou 1',
      ],
    ],
    returns:
      'Promessa que resolve com { parts }: a contagem final de cada parte como { tally } (tally null numa parte sem dado personalizado).',
    errors: [
      'ROLL_CHOICE_EXPIRED',
      'ROLL_ALREADY_CHOSEN',
      'FORBIDDEN',
      'INVALID_MESSAGE',
      'RATE_LIMITED',
      'PREVIEW_ONLY',
      'OFFLINE',
    ],
    example: `// 2dL8 da Lork: o 2º dado caiu na face mista (Sucesso ou Falha); a ficha escolhe Sucesso.
const rolagem = await lorkarium.dice.roll({ expression: '2dL8', label: 'Teste' });
const picks = rolagem.dice
  .map((dado, die) => ({ dado, die }))
  .filter(({ dado }) => dado.face && dado.face.options.length === 2)
  .map(({ die }) => ({ part: 0, die, option: 0 }));
const contagem = picks.length
  ? (await lorkarium.dice.choose(rolagem.rollId, picks)).parts[0].tally
  : rolagem.tally;
const { symbols } = await lorkarium.dice.custom.list();
const sucesso = symbols.find((simbolo) => simbolo.name === 'Sucesso');
document.getElementById('sucessos').textContent = String(contagem.net[sucesso.id] ?? 0);`,
  },
  {
    signature: 'lorkarium.dice.custom.list()',
    summary:
      'Os dados personalizados e os símbolos da mesa (a página "Dados da mesa"), para a ficha ler o nome e a cor de cada símbolo da contagem. As faces vêm sem imagem. Não precisa de permissão no manifesto. Na prévia do editor lê a mesa aberta.',
    params: [],
    returns:
      'Promessa que resolve com { symbols, dice }: cada símbolo como { id, name, color, cancels } (cancels é o id do par que ele anula) e cada dado como { id, code, name, shape, faces, planLocked }, cada face como { label, options }.',
    errors: ['UNAVAILABLE', 'PREVIEW_ONLY'],
    example: `const { symbols, dice } = await lorkarium.dice.custom.list();
const lork = dice.find((dado) => dado.code === 'L');
console.info(lork ? lork.name + ': ' + lork.faces.length + ' faces' : 'Mesa sem o dado L');
console.info(symbols.map((simbolo) => simbolo.name).join(', '));`,
  },
];
