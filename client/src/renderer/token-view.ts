import { shownTokenImageOf } from '@/lib/shown-token-image';
import type {
  BarColorDto,
  ConditionColorDto,
  ConditionIconDto,
  ConditionLookDto,
  ConditionToneDto,
  TokenDto,
  TokenFrameDto,
  TokenFramingDto,
  TokenLayerDto,
  TokenSideDto,
} from '@lorkarium/contracts';
import type { Cell, TokenBox } from '@lorkarium/game-core';
import { barFill, type BarFill } from '@/lib/bar-display';
import { levelOf, type BoardSight } from '@/lib/board-sight';
import type { PatrolPoses } from '@/lib/patrol-poses';
import { tokenLooksOf } from '@/lib/condition-order';
import { shownStacksOf } from '@/lib/condition-stacks';
import { shownFramingOf } from '@/lib/token-framing';
import { assetUrlOf } from '@/services/assets-api';
import { auraViewOf, type AuraView } from './aura-view';

/** The image of a token; `null` keeps the initials disc. Not a secret: every viewer gets it. */
export type TokenArtView = Readonly<{
  url: string;
  frame: TokenFrameDto;
  /** Used by the round frame only; `null` while a bar phase image shows (another image). */
  framing: TokenFramingDto | null;
  flipX: boolean;
  flipY: boolean;
}>;

/** The bar drawn under a token: always the one at position 0, when the viewer may see it. */
export type TokenBarView = BarFill & Readonly<{ color: BarColorDto }>;

/** A condition drawn on a token: its icon in its color (`null`: its tone's), the rounds it has
 *  left (`null`: until removed), its stacks (`null`: it does not stack) and the url of its image
 *  (`null`: the icon; the icon also stands in while the image loads or when it fails). */
export type ConditionMarkView = Readonly<{
  icon: ConditionIconDto;
  tone: ConditionToneDto;
  color: ConditionColorDto | null;
  remainingRounds: number | null;
  stacks: number | null;
  imageUrl: string | null;
}>;

export type TokenView = Readonly<{
  id: string;
  /** Shown under the token, to everyone, while it is hovered or selected. */
  name: string;
  initials: string;
  ring: TokenSideDto;
  col: number;
  row: number;
  width: number;
  height: number;
  bar: TokenBarView | null;
  layer: TokenLayerDto;
  /** On the active layer: a click or a marquee may take it. */
  pickable: boolean;
  selected: boolean;
  draggable: boolean;
  /** The token of the combatant on turn: the gold ring. */
  onTurn: boolean;
  /** Every condition that is only an icon, the heaviest first; the strip decides how many fit. */
  conditions: readonly ConditionMarkView[];
  /** How its conditions change the token itself (translucent, greyed out), each once. */
  looks: readonly ConditionLookDto[];
  art: TokenArtView | null;
  /** Where it looks (0 = right, clockwise): the image and the mark on the border turn with it. */
  facing: number;
  /** The mark on the border: only creatures (tokens layer) look somewhere; a chest just turns. */
  facingMark: boolean;
  /** A fallen foe: the red cross over a dimmed token, for every viewer. */
  defeated: boolean;
  /** Hidden from the players: only the master and its controllers ever get it, so whoever draws
   *  it sees it translucent with the crossed eye. */
  hidden: boolean;
  /** In the penumbra of this viewer: a black shape of the footprint (round or square), and
   *  nothing else. `null` when it is seen. */
  silhouette: 'round' | 'square' | null;
  /** On the floor of its layer, under every token of it; `null` without aura or as a silhouette. */
  aura: AuraView | null;
  /** How long its move to this cell glides: a patrol's whole step (`1000 / speed` ms); `null`
   *  for the short glide of any other move and of a patrol in the `step` gait. Never redraws the
   *  token. */
  glideMs: number | null;
  /** How many times it crossed a portal: a new count puts it in its cell at once, with no slide
   *  that would tell the way. */
  teleports: number;
}>;

/** What the tokens of a view are built from (a part of the `BoardViewInput`). */
export type TokenViewInput = Readonly<{
  tokens: readonly TokenDto[];
  /** What this viewer sees (absent: everything). */
  sight?: BoardSight;
  selectedTokenIds: readonly string[];
  activeLayer: TokenLayerDto;
  /** A turn of this viewer waiting for the server, by token id. */
  facingPreview: Readonly<Record<string, number>>;
  /** A resize of this viewer waiting for the server (or being dragged), by token id. */
  resizePreview: Readonly<Record<string, TokenBox>>;
  /** Where other people are dragging tokens, by id. */
  dragged: Readonly<Record<string, Cell>>;
  /** Where the running patrols walk the tokens, by id (absent: none): below a drag or a resize. */
  patrols?: PatrolPoses;
  /** How many times each token crossed a portal, by id (absent: never). */
  teleports?: Readonly<Record<string, number>>;
  /** Reconnecting: nothing is draggable. */
  readOnly: boolean;
  /** The tokens of the entry on turn in the combat; none out of combat. */
  currentTokenIds: readonly string[];
}>;

/** The tokens as drawn, bottom first (layer, then the stack order of the server), through the sight filter: hidden tokens are not
 *  drawn, those in the penumbra become silhouettes.
 *
 *  Example: `tokenViewsOf({ tokens, selectedTokenIds, activeLayer: 'tokens', … })[0]?.pickable` */
export function tokenViewsOf(input: TokenViewInput): TokenView[] {
  const { sight } = input;
  return inDrawingOrder(input.tokens).flatMap((token) => {
    const view = tokenViewOf(token, input);
    const level = sight ? levelOf(sight, token.id) : 'seen';
    if (level === 'hidden') return [];
    return level === 'silhouette' ? [silhouetteOf(view, token)] : [view];
  });
}

// The image stays: the canvas paints it black, so a cut-out PNG shows its outline. With no image
// the token is the disc of initials whatever its frame, and so is its shade.
function silhouetteOf(view: TokenView, token: TokenDto): TokenView {
  return {
    ...view,
    silhouette: token.frame === 'square' && shownTokenImageOf(token) !== null ? 'square' : 'round',
    name: '',
    initials: '',
    bar: null,
    conditions: [],
    looks: [],
    facingMark: false,
    defeated: false,
    hidden: false,
    onTurn: false,
    pickable: false,
    draggable: false,
    selected: false,
    aura: null,
  };
}

function tokenViewOf(token: TokenDto, input: TokenViewInput): TokenView {
  const first = token.bars.find(({ position }) => position === 0);
  const box = input.resizePreview[token.id];
  const held = box ?? input.dragged[token.id];
  const walking = held ? undefined : input.patrols?.get(token.id);
  const at = held ?? walking ?? token;
  const pickable = token.layer === input.activeLayer;
  const width = box?.width ?? token.width;
  const height = box?.height ?? token.height;
  return {
    id: token.id,
    name: token.name,
    initials: token.initials,
    ring: token.side,
    col: at.col,
    row: at.row,
    width,
    height,
    bar: first ? { ...barFill(first), color: first.color } : null,
    layer: token.layer,
    pickable,
    selected: input.selectedTokenIds.includes(token.id),
    draggable: pickable && token.canControl && !input.readOnly,
    onTurn: input.currentTokenIds.includes(token.id),
    ...conditionsOf(token),
    art: artOf(token),
    facing: input.facingPreview[token.id] ?? walking?.facing ?? token.facing,
    facingMark: token.layer === 'tokens',
    defeated: token.defeated,
    hidden: token.hidden,
    silhouette: null,
    aura: auraViewOf({ ...token, col: at.col, row: at.row, width, height }),
    glideMs: walking?.glideMs ?? null,
    teleports: input.teleports?.[token.id] ?? 0,
  };
}

function conditionsOf(token: TokenDto): Pick<TokenView, 'conditions' | 'looks'> {
  const { looks, marks } = tokenLooksOf(token.conditions);
  const conditions = marks.map((mark) => ({
    icon: mark.icon,
    tone: mark.tone,
    color: mark.color,
    remainingRounds: mark.remainingRounds,
    stacks: shownStacksOf(mark),
    imageUrl: mark.imageAssetId === null ? null : assetUrlOf(mark.imageAssetId),
  }));
  return { conditions, looks };
}

function artOf(token: TokenDto): TokenArtView | null {
  const image = shownTokenImageOf(token);
  if (image === null) return null;
  const { frame, flipX, flipY } = token;
  return { url: assetUrlOf(image), frame, framing: shownFramingOf(token), flipX, flipY };
}

// Bottom first: what is drawn later covers it, and takes the press.
const DRAWING_RANK: Readonly<Record<TokenLayerDto, number>> = {
  background: 0,
  objects: 1,
  tokens: 2,
};

function inDrawingOrder(tokens: readonly TokenDto[]): TokenDto[] {
  return tokens.toSorted(
    (a, b) => DRAWING_RANK[a.layer] - DRAWING_RANK[b.layer] || a.stackOrder - b.stackOrder,
  );
}
