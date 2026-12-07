import type { CustomDieFaceDto, CustomDieSymbolDto } from '@lorkarium/contracts';
import { cn } from '@/lib/utils';
import { faceBackgroundOf, faceTitleOf } from './face-look';

export type FaceChipSize = 'sm' | 'md' | 'lg';

export type FaceChipProps = Readonly<{
  face: CustomDieFaceDto;
  /** The table's symbols, which give each face its color and its name. */
  symbols: readonly CustomDieSymbolDto[];
  size?: FaceChipSize;
}>;

const BOX: Readonly<Record<FaceChipSize, string>> = {
  sm: 'size-7 text-sm',
  md: 'size-11 text-xl',
  lg: 'size-14 text-2xl',
};

/** One face as the die wears it: the colors of the symbols it gives (the user's colors, by
 *  `style`) in hard 135° bands by weight, as the 3D die paints it; its label and the count (×2)
 *  at half size in the corner, outlined dark to read over any band. Its title reads what it gives.
 *
 *  Example: `<FaceChip face={die.faces[0]} symbols={catalog.symbols} size="sm" />` */
export function FaceChip({ face, symbols, size = 'md' }: FaceChipProps): React.JSX.Element {
  const count = highestCountOf(face);
  return (
    <span
      title={faceTitleOf(face, symbols)}
      style={{ background: faceBackgroundOf(face, symbols) }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center rounded-sm font-display font-semibold text-white tabular-nums [text-shadow:0_0_1px_rgb(0_0_0),0_0_2px_rgb(0_0_0/0.8)]',
        BOX[size],
      )}
    >
      {face.label}
      {count > 1 && (
        <span className="absolute top-px right-0.5 font-sans text-[0.5em] leading-none">
          ×{count}
        </span>
      )}
    </span>
  );
}

function highestCountOf(face: CustomDieFaceDto): number {
  const counts = face.options.flatMap((option) => option.symbols.map((entry) => entry.count));
  return Math.max(1, ...counts);
}
