import type { TokenDto } from '@lorkarium/contracts';
import { useId } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { FRAMING_TEXT } from '@/features/tokens/token-messages';
import type { TokenStyle } from '@/services/table-board-commands';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import { LOOK_GROUP_TITLE } from './board-messages';
import { TokenFormItems } from './token-form-items';

export const NEEDS_IMAGE_HINT = 'Ponha uma imagem primeiro.';

export type TokenLookItemsProps = Readonly<{
  /** The token right clicked. */
  token: TokenDto;
  /** The ids the menu acts on: the selection when the token is in it, else that token. */
  targetIds: readonly string[];
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  onChangeImage: (tokenId: string) => void;
  onChangeAura: (tokenId: string) => void;
  onFrameRound: (tokenId: string) => void;
  onEditForms?: (tokenId: string) => void;
  /** Sends the style to every target. */
  onRestyle: (style: TokenStyle) => void;
}>;

/** The token menu's "Aparência ▸": "Imagem…" and "Aura…" (that token alone, "Aura…" for whoever
 *  controls it), "Tirar aura" (the targets with an aura that the viewer controls, at once), the
 *  "Forma" section (that token alone, with forms), then "Borda redonda", "Ajustar
 *  enquadramento…" and the flips, which act on every target and wait for an image.
 *
 *  Example: `<TokenLookItems token={token} targetIds={ids} board={board} interaction={interaction} onChangeImage={openImage} onChangeAura={openAura} onFrameRound={openFraming} onRestyle={restyle} />` */
export function TokenLookItems(props: TokenLookItemsProps): React.JSX.Element {
  const { token, targetIds } = props;
  const alone = targetIds.length === 1;
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{LOOK_GROUP_TITLE}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-52">
        {alone && (
          <DropdownMenuItem onSelect={() => props.onChangeImage(token.id)}>
            Imagem…
          </DropdownMenuItem>
        )}
        <AuraItems {...props} alone={alone} />
        {alone && (
          <TokenFormItems
            token={token}
            board={props.board}
            interaction={props.interaction}
            onEditForms={props.onEditForms}
          />
        )}
        <DropdownMenuSeparator />
        <FrameAndFlipItems {...props} alone={alone} />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

type AloneProps = TokenLookItemsProps & Readonly<{ alone: boolean }>;

function AuraItems(props: AloneProps): React.JSX.Element {
  const { token, interaction } = props;
  const unaura = useAuraTargets(props.board, props.targetIds);
  const takeAway = (): void => {
    void interaction
      .getState()
      .command((commands, scope) => commands.restyleTokens(scope, unaura, { aura: null }));
  };
  return (
    <>
      {props.alone && token.canControl && (
        <DropdownMenuItem onSelect={() => props.onChangeAura(token.id)}>Aura…</DropdownMenuItem>
      )}
      {unaura.length > 0 && <DropdownMenuItem onSelect={takeAway}>Tirar aura</DropdownMenuItem>}
    </>
  );
}

// The targets that have an aura to take away and that the viewer controls: the server refuses
// the whole restyle if one is not theirs.
function useAuraTargets(board: StoreApi<BoardStore>, ids: readonly string[]): readonly string[] {
  const tokens = useBoard(board, (current) => current.board?.tokens);
  const wearing = (tokens ?? []).filter(({ id, aura, canControl }) => {
    return ids.includes(id) && aura !== null && canControl;
  });
  return wearing.map(({ id }) => id);
}

// The frame and the flips only mean something on an image: without one they wait for it.
function FrameAndFlipItems(props: AloneProps): React.JSX.Element {
  const { token, onRestyle } = props;
  const noImage = token.imageAssetId === null;
  const hintId = useId();
  const described = noImage ? hintId : undefined;
  const flip = (axis: 'flipX' | 'flipY', label: string): React.JSX.Element => (
    <DropdownMenuCheckboxItem
      checked={token[axis]}
      disabled={noImage}
      aria-describedby={described}
      onSelect={() => onRestyle({ [axis]: !token[axis] })}
    >
      {label}
    </DropdownMenuCheckboxItem>
  );
  return (
    <>
      <RoundFrameItems {...props} described={described} />
      {flip('flipX', 'Inverter na horizontal')}
      {flip('flipY', 'Inverter na vertical')}
      {noImage && (
        <p id={hintId} className="px-2 py-1 text-xs text-muted-foreground">
          {NEEDS_IMAGE_HINT}
        </p>
      )}
    </>
  );
}

type RoundFrameItemsProps = AloneProps & Readonly<{ described: string | undefined }>;

// Each image asks for its own framing: one token is framed in the dialog, a group goes round
// centered, as before.
function RoundFrameItems(props: RoundFrameItemsProps): React.JSX.Element {
  const { token, onRestyle } = props;
  const round = token.frame === 'round';
  const framable = props.alone && token.imageAssetId !== null;
  const toggle = (): void => {
    if (round) onRestyle({ frame: 'square' });
    else if (framable) props.onFrameRound(token.id);
    else onRestyle({ frame: 'round' });
  };
  return (
    <>
      <DropdownMenuCheckboxItem
        checked={round}
        disabled={token.imageAssetId === null}
        aria-describedby={props.described}
        onSelect={toggle}
      >
        Borda redonda
      </DropdownMenuCheckboxItem>
      {round && framable && (
        <DropdownMenuItem onSelect={() => props.onFrameRound(token.id)}>
          {FRAMING_TEXT.adjust}
        </DropdownMenuItem>
      )}
    </>
  );
}
