import type { TokenDto } from '@lorkarium/contracts';
import { shownTokenImageOf } from '@/lib/shown-token-image';
import { shownFramingOf } from '@/lib/token-framing';
import { sideRingVar } from '@/lib/token-side';
import { cn } from '@/lib/utils';
import { TokenFace } from './token-face';

export type TokenAvatarProps = Readonly<{
  token: Pick<TokenDto, 'initials' | 'imageAssetId' | 'frame' | 'side'> &
    Partial<Pick<TokenDto, 'phaseImageAssetId' | 'framing'>>;
  /** `sm` for a member under its group; `lg` for a list of portraits (the saved tokens). */
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}>;

const AVATAR_SIZE: Readonly<Record<NonNullable<TokenAvatarProps['size']>, string>> = {
  sm: 'size-6 text-[10px]',
  md: 'size-8 text-[11px]',
  lg: 'size-10 text-xs',
};

/** The token's face in the panel: its image in its frame, or its initials, with the ring of its
 *  side (the same tone as on the board).
 *
 *  Example: `<TokenAvatar token={kael} />` */
export function TokenAvatar({ token, size = 'md', className }: TokenAvatarProps) {
  return (
    <span
      className={cn('shrink-0', token.frame === 'round' && 'rounded-full', className)}
      style={{ boxShadow: `0 0 0 2px ${sideRingVar(token.side)}` }}
    >
      <TokenFace
        initials={token.initials}
        imageAssetId={shownTokenImageOf(token)}
        round={token.frame === 'round'}
        framing={shownFramingOf({
          framing: token.framing ?? null,
          phaseImageAssetId: token.phaseImageAssetId,
        })}
        className={cn('bg-muted text-foreground', AVATAR_SIZE[size])}
      />
    </span>
  );
}
