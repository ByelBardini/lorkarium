import type {
  CustomDieFaceDto,
  CustomDieOptionDto,
  CustomDieSymbolDto,
} from '@lorkarium/contracts';
import { bandStopsOf, faceColorBandsOf } from '@lorkarium/dice-renderer';
import { memberColorCss } from '@/lib/member-color';

// A face with no symbol has no color of its own: the muted surface.
const BLANK_COLOR = 'var(--muted)';

const UNIT_SQUARE = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];
// CSS's 135deg runs from the top left corner to the bottom right one (y grows downward).
const TOP_LEFT_TO_BOTTOM_RIGHT = { x: Math.SQRT1_2, y: Math.SQRT1_2 };

/** What a face gives, read aloud: "Vale 1", "Em branco", "2 Sucesso", "Sucesso ou Falha".
 *
 *  Example: `faceTitleOf(fate.faces[0], symbols) // 'Vale 1'` */
export function faceTitleOf(
  face: CustomDieFaceDto,
  symbols: readonly CustomDieSymbolDto[],
): string {
  if (face.options.length === 0) return 'Em branco';
  return face.options.map((option) => optionTitleOf(option, symbols)).join(' ou ');
}

function optionTitleOf(option: CustomDieOptionDto, symbols: readonly CustomDieSymbolDto[]): string {
  const given = option.symbols.map(({ symbolId, count }) => {
    const name = symbols.find((symbol) => symbol.id === symbolId)?.name ?? '?';
    return count > 1 ? `${count} ${name}` : name;
  });
  if (option.value !== null) given.push(`Vale ${option.value}`);
  return given.length > 0 ? given.join(' + ') : 'Em branco';
}

/** The CSS background of a face: the whole face in hard bands at 135°, one per color it gives
 *  (in the order of the table's symbols), each covering its weight's share of the area; one
 *  color is the face whole, no symbol the muted surface. The bands are the 3D die's own
 *  (`faceColorBandsOf`), so the chip and the rolled die agree.
 *
 *  Example: `faceBackgroundOf(sucesso2Falha1, symbols) // 'linear-gradient(135deg, #e0b25c 59.18%, #7c3aed 59.18%)'` */
export function faceBackgroundOf(
  face: CustomDieFaceDto,
  symbols: readonly CustomDieSymbolDto[],
): string {
  const bands = faceColorBandsOf(withKnownSymbols(face, symbols), symbols);
  const colors = bands.map((band) =>
    band.color === null ? BLANK_COLOR : memberColorCss(band.color),
  );
  if (colors.length === 1) return colors[0] ?? BLANK_COLOR;
  const fractions = bands.map((band) => band.fraction);
  const { edges } = bandStopsOf(UNIT_SQUARE, TOP_LEFT_TO_BOTTOM_RIGHT, fractions);
  return `linear-gradient(135deg, ${hardStopsOf(colors, edges)})`;
}

// The editor can hold a face citing a symbol the table deleted; the bands would refuse it.
function withKnownSymbols(
  face: CustomDieFaceDto,
  symbols: readonly CustomDieSymbolDto[],
): CustomDieFaceDto {
  const known = new Set(symbols.map((symbol) => symbol.id));
  const options = face.options.map((option) => ({
    ...option,
    symbols: option.symbols.filter((entry) => known.has(entry.symbolId)),
  }));
  return { ...face, options };
}

// Each edge closes one color and opens the next at the same point: hard, no blending.
function hardStopsOf(colors: readonly string[], edges: readonly number[]): string {
  return edges
    .flatMap((edge, index) => [
      `${colors[index]} ${percentOf(edge)}`,
      `${colors[index + 1]} ${percentOf(edge)}`,
    ])
    .join(', ');
}

function percentOf(edge: number): string {
  return `${Number((edge * 100).toFixed(2))}%`;
}
