import type { TokenFramingDto } from '@lorkarium/contracts';
import { useState } from 'react';
import { assetUrlOf } from '@/services/assets-api';
import { faceStyleOf, type FramingSize } from '@/lib/token-framing';
import { cn } from '@/lib/utils';

export type TokenFaceProps = Readonly<{
  initials: string;
  imageAssetId: string | null;
  round: boolean;
  /** Which part of the image the round face shows (the board's disc); `null` or absent: centered.
   *  The square face shows the image as it always did. */
  framing?: TokenFramingDto | null;
  /** Size, border and the text size of the initials. */
  className?: string;
  /** Empty when the face sits beside the name; a name when it stands alone. */
  alt?: string;
}>;

/** The face of a token: its image, or its initials when it has none or the image fails to load
 *  (the same fallback as the board). Round with a framing, it shows the disc the board shows.
 *
 *  Example: `<TokenFace initials="LY" imageAssetId={token.imageAssetId} round framing={token.framing} className="size-7" />` */
export function TokenFace(props: TokenFaceProps): React.JSX.Element {
  const { initials, imageAssetId, round } = props;
  const [brokenId, setBrokenId] = useState<string | null>(null);
  const frame = cn(round && 'rounded-full', props.className);
  if (imageAssetId === null || brokenId === imageAssetId) {
    return (
      <span aria-hidden="true" className={cn(frame, 'grid place-items-center font-semibold')}>
        {initials}
      </span>
    );
  }
  const framing = round ? (props.framing ?? null) : null;
  const image = { src: assetUrlOf(imageAssetId), alt: props.alt ?? '' };
  const onError = (): void => setBrokenId(imageAssetId);
  if (framing === null) {
    return <img {...image} onError={onError} className={cn(frame, 'object-cover')} />;
  }
  return <FramedFace image={image} framing={framing} frame={frame} onError={onError} />;
}

type FramedFaceProps = Readonly<{
  image: Readonly<{ src: string; alt: string }>;
  framing: TokenFramingDto;
  frame: string;
  onError: () => void;
}>;

// The image's own size is only known once it loads; until then it covers the face centered.
// `block`, like the plain image: an inline box leaves the line's gap below it in the avatar's ring.
function FramedFace({ image, framing, frame, onError }: FramedFaceProps): React.JSX.Element {
  const [loaded, setLoaded] = useState<(FramingSize & { src: string }) | null>(null);
  const size = loaded?.src === image.src && loaded.width > 0 ? loaded : null;
  const onLoad = (event: React.SyntheticEvent<HTMLImageElement>): void => {
    const { naturalWidth, naturalHeight } = event.currentTarget;
    setLoaded({ src: image.src, width: naturalWidth, height: naturalHeight });
  };
  return (
    <span className={cn(frame, 'relative block overflow-hidden')}>
      <img
        {...image}
        onLoad={onLoad}
        onError={onError}
        style={size ? faceStyleOf(framing, size) : undefined}
        className={cn('absolute max-w-none', !size && 'inset-0 size-full object-cover')}
      />
    </span>
  );
}
