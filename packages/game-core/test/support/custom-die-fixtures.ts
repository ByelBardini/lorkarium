import type {
  CustomDieDefinition,
  CustomDieFace,
  CustomDieOption,
  CustomDieSymbol,
} from '../../src/custom-die';

/** Precisão (p), Controle (c) and Pressão (x): the Lork symbols, none cancels another. */
export const LORK_SYMBOLS: readonly CustomDieSymbol[] = [
  { id: 'p', name: 'Precisão', cancels: null },
  { id: 'c', name: 'Controle', cancels: null },
  { id: 'x', name: 'Pressão', cancels: null },
];

/** Sucesso (s) cancels Falha (f) one for one; Vantagem (v) stands alone. */
export const PAIRED_SYMBOLS: readonly CustomDieSymbol[] = [
  { id: 's', name: 'Sucesso', cancels: 'f' },
  { id: 'f', name: 'Falha', cancels: 's' },
  { id: 'v', name: 'Vantagem', cancels: null },
];

export function optionOf(
  counts: Record<string, number>,
  value: number | null = null,
): CustomDieOption {
  const symbols = Object.entries(counts).map(([symbolId, count]) => ({ symbolId, count }));
  return { symbols, value };
}

export function faceOf(label: string, ...options: CustomDieOption[]): CustomDieFace {
  return { label, options };
}

/** The Lork d8: 1 Precisão×2, 3 Precisão|Controle, 6 Controle|Pressão, 8 Pressão×2. */
export const LORK_D8: CustomDieDefinition = {
  code: 'L8',
  shape: 'd8',
  faces: [
    faceOf('1', optionOf({ p: 2 })),
    faceOf('2', optionOf({ p: 1 })),
    faceOf('3', optionOf({ p: 1 }), optionOf({ c: 1 })),
    faceOf('4', optionOf({ c: 1 })),
    faceOf('5', optionOf({ c: 1 })),
    faceOf('6', optionOf({ c: 1 }), optionOf({ x: 1 })),
    faceOf('7', optionOf({ x: 1 })),
    faceOf('8', optionOf({ x: 2 })),
  ],
};

export function lorkFace(label: string): CustomDieFace {
  const face = LORK_D8.faces.find((candidate) => candidate.label === label);
  if (!face) throw new RangeError(`Lork d8 has no face '${label}': expected '1' to '8'.`);
  return face;
}

export const FATE_PLUS = faceOf('+', optionOf({}, 1));
export const FATE_MINUS = faceOf('−', optionOf({}, -1));
export const FATE_BLANK = faceOf('');
