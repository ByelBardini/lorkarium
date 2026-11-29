import { CONE_ANGLE_MAX, type TokenAuraDto, type TokenFramingDto } from '@lorkarium/contracts';
import { useState } from 'react';
import { ImageSourceButtons } from '@/components/image-source-buttons';
import { useImageSender, type ImageSender } from '@/components/use-image-sender';
import { barFill } from '@/lib/bar-display';
import { parseConeField } from '@/lib/cone-form';
import { imageOfClipboard } from '@/lib/image-file';
import { lightColorCss } from '@/lib/light-color';
import { parseRangeFields, type SceneDistance } from '@/lib/range-form';
import { sideRingVar } from '@/lib/token-side';
import { cn } from '@/lib/utils';
import { assetUrlOf, type AssetsApi } from '@/services/assets-api';
import { parseAuraForm } from './aura-form-state';
import { auraToneCss } from './aura-tone';
import { barSampleOf } from './bar-form-state';
import { BarTrack } from './bar-track';
import { TokenFace } from './token-face';
import { previewMetaOf, type TokenFormValues } from './token-form-state';

export type TokenPreviewProps = Readonly<{
  form: TokenFormValues;
  /** Where a chosen image is sent. */
  image: Readonly<{ campaignId: string; assets: AssetsApi }>;
  /** The image the server kept, or `null` when it was removed. */
  onImage: (assetId: string | null) => void;
  /** The scene's cell: the glow of the light is read in its unit. */
  distance: SceneDistance;
  /** The part of the image the round disc shows, as on the board (`null`/absent: centered). */
  framing?: TokenFramingDto | null;
}>;

// One cell of the illustration, and the largest the disc grows (a 4 × 4 already fills it).
const CELL_PX = 52;
const MAX_DISC_PX = 216;
// The glow may pass the stage (it is clipped there), but not grow without end.
const MAX_GLOW_PX = 560;

/** The column beside the tabs: the token as it will look (ring of its side, image or initials,
 *  its first bar, the glow of its light, its aura) with its name and a summary, and the one place of the
 *  image: dropping or pasting on the picture sends it, and under the name come "Escolher imagem",
 *  the bin and the link button. An illustration, not the board: the real token appears only
 *  through the confirmed event.
 *
 *  Example: `<TokenPreview form={form} image={{ campaignId, assets }} onImage={setImage} distance={scene} />` */
export function TokenPreview(props: TokenPreviewProps): React.JSX.Element {
  const { form, image, onImage } = props;
  const sender = useImageSender({
    campaignId: image.campaignId,
    purpose: 'token',
    assets: image.assets,
    onSent: (asset) => onImage(asset.id),
  });
  const name = form.name.trim();
  return (
    <section
      aria-label="Prévia do token"
      aria-busy={sender.busy}
      className="flex flex-row items-start gap-4 md:h-full md:flex-col md:items-stretch"
    >
      <PreviewStage
        form={form}
        sender={sender}
        distance={props.distance}
        framing={props.framing ?? null}
      />
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-col gap-1 md:text-center">
          <span
            className={cn(
              'font-display text-[22px] leading-tight font-semibold',
              name ? 'text-foreground' : 'text-placeholder',
            )}
          >
            {name || 'Sem nome'}
          </span>
          <span className="text-xs text-muted-foreground">{previewMetaOf(form)}</span>
        </div>
        <div className="flex flex-col gap-2 md:mt-auto">
          <ImageSourceButtons
            sender={sender}
            hasImage={form.imageAssetId !== null}
            onRemove={() => onImage(null)}
          />
          <p className="hidden text-[11px] leading-relaxed text-placeholder md:block md:text-center">
            Arraste pro quadro ou cole com Ctrl+V · PNG, JPEG ou WebP até 20 MB
          </p>
        </div>
      </div>
    </section>
  );
}

type PreviewStageProps = Readonly<{
  form: TokenFormValues;
  sender: ImageSender;
  distance: SceneDistance;
  framing: TokenFramingDto | null;
}>;

// The picture takes a dropped or pasted image ("Solta aqui" while a file is over it).
function PreviewStage(props: PreviewStageProps): React.JSX.Element {
  const { form, sender, distance } = props;
  const [over, setOver] = useState(false);
  return (
    <div
      role="group"
      aria-label="Imagem do token"
      tabIndex={0}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        sender.sendFile(imageOfClipboard(event.dataTransfer));
      }}
      onPaste={(event) => sender.sendFile(imageOfClipboard(event.clipboardData))}
      className={cn(
        'relative aspect-square w-28 shrink-0 overflow-hidden rounded-lg border bg-panel outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring md:w-full',
        over ? 'border-primary' : 'border-divider',
      )}
      style={GRID_STYLE}
    >
      <AuraGlow form={form} distance={distance} />
      <LightGlow form={form} distance={distance} />
      <PreviewDisc form={form} framing={props.framing} />
      {over && (
        <span className="absolute inset-0 grid place-items-center bg-panel/80 text-sm font-semibold text-primary">
          Solta aqui
        </span>
      )}
    </div>
  );
}

// The faint gold grid of the board, the same illustration as the campaign covers.
const GRID_STYLE: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(rgb(197 164 109 / 0.08) 1px, transparent 1px), linear-gradient(90deg, rgb(197 164 109 / 0.08) 1px, transparent 1px)',
  backgroundSize: `${CELL_PX}px ${CELL_PX}px`,
};

// The warm gold of a neutral light, the glow before lights had a color.
const NEUTRAL_GLOW_RGB = '226 199 147';

// The light itself (an illustration of the domain, not decoration): as wide as the dim reaches,
// in the tone of the light, and a wedge toward the facing when the beam is narrower than 360°.
function LightGlow({
  form,
  distance,
}: Readonly<{ form: TokenFormValues; distance: SceneDistance }>) {
  const parsed = parseRangeFields(form.light, distance, { missingBright: '' });
  if (!form.light.on || !parsed.ok || !parsed.range) return null;
  const reach = parsed.range.bright + parsed.range.dim;
  const size = Math.min(MAX_GLOW_PX, reach * 2 * CELL_PX + discPx(form.width));
  return (
    <span
      data-light-glow
      aria-hidden="true"
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
      style={{
        width: size,
        height: size,
        background: glowOf(glowRgbOf(form.lightColor)),
        ...wedgeOf(form),
      }}
    />
  );
}

// CSS conic gradients start at the top and turn clockwise; a facing of 0 looks right (90deg).
function wedgeOf(form: TokenFormValues): React.CSSProperties {
  const parsed = parseConeField(form.lightAngle);
  if (!parsed.ok || parsed.angle >= CONE_ANGLE_MAX) return {};
  const from = form.facing - parsed.angle / 2 + 90;
  return {
    maskImage: `conic-gradient(from ${from}deg, #000 0deg ${parsed.angle}deg, transparent ${parsed.angle}deg)`,
  };
}

function glowRgbOf(color: TokenFormValues['lightColor']): string {
  const hex = lightColorCss(color);
  return hex ? rgbOfHex(hex) : NEUTRAL_GLOW_RGB;
}

function rgbOfHex(hex: string): string {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16)).join(' ');
}

// The aura under the token: the footprint grown by the radius, round around the preview's disc, in the
// tone the board draws (or the image itself, whole, behind the disc); nothing while mistyped.
function AuraGlow({
  form,
  distance,
}: Readonly<{ form: TokenFormValues; distance: SceneDistance }>) {
  const parsed = parseAuraForm(form.aura, distance);
  if (!parsed.ok || !parsed.aura) return null;
  const { aura } = parsed;
  return (
    <span
      data-aura-glow
      aria-hidden="true"
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 overflow-hidden"
      style={auraGlowStyle(form, aura)}
    >
      {aura.kind === 'image' && (
        <img
          src={assetUrlOf(aura.imageAssetId)}
          alt=""
          className={aura.shape === 'round' ? 'size-full object-cover' : 'size-full object-contain'}
        />
      )}
    </span>
  );
}

function auraGlowStyle(form: TokenFormValues, aura: TokenAuraDto): React.CSSProperties {
  const grow = aura.radius * 2 * CELL_PX;
  const tone = auraToneCss(aura);
  if (aura.kind === 'image' && aura.shape === 'round') return roundGlowStyle(form, aura, grow);
  return {
    width: Math.min(MAX_GLOW_PX, discPx(form.width) + grow),
    height: Math.min(MAX_GLOW_PX, discPx(form.height) + grow),
    borderRadius: aura.radius * CELL_PX + Math.min(discPx(form.width), discPx(form.height)) / 2,
    opacity: aura.opacity / 100,
    background: tone ? auraFillOf(rgbOfHex(tone)) : undefined,
  };
}

// The circle across the longer side of the disc, as the board cuts a round image aura.
function roundGlowStyle(
  form: TokenFormValues,
  aura: TokenAuraDto,
  grow: number,
): React.CSSProperties {
  const side = Math.max(discPx(form.width), discPx(form.height)) + grow;
  const size = Math.min(MAX_GLOW_PX, side);
  return { width: size, height: size, borderRadius: '50%', opacity: aura.opacity / 100 };
}

function auraFillOf(rgb: string): string {
  return `radial-gradient(closest-side, rgb(${rgb} / 0.55) 55%, rgb(${rgb} / 0.15) 100%)`;
}

function glowOf(rgb: string): string {
  return `radial-gradient(circle, rgb(${rgb} / 0.22) 0%, rgb(${rgb} / 0.08) 55%, rgb(${rgb} / 0) 70%)`;
}

type PreviewDiscProps = Readonly<{ form: TokenFormValues; framing: TokenFramingDto | null }>;

function PreviewDisc({ form, framing }: PreviewDiscProps): React.JSX.Element {
  const width = discPx(form.width);
  const height = discPx(form.height);
  const firstBar = form.bars[0];
  const sample = firstBar ? barSampleOf(firstBar) : null;
  return (
    <span
      className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
      style={{ width, height }}
    >
      <span
        className="absolute inset-[7%] overflow-hidden rounded-full bg-muted text-foreground"
        style={{
          boxShadow: `0 0 0 3px ${sideRingVar(form.side)}`,
          fontSize: Math.max(14, Math.min(44, Math.min(width, height) * 0.26)),
        }}
      >
        <TokenFace
          initials={form.initials || '?'}
          imageAssetId={form.imageAssetId}
          round
          framing={framing}
          alt="Imagem escolhida"
          className="size-full tracking-[0.04em]"
        />
      </span>
      {firstBar && sample && (
        <BarTrack
          fill={barFill(sample)}
          color={firstBar.color}
          className="absolute inset-x-[14%] top-[calc(100%+4px)]"
        />
      )}
    </span>
  );
}

function discPx(cells: number): number {
  return Math.min(MAX_DISC_PX, cells * CELL_PX);
}
