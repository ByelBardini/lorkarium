import { tokenLayerDto, type TokenDto, type TokenLayerDto } from '@lorkarium/contracts';
import { useId, useMemo } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TokenPortalItem } from '@/features/portals/token-portal-item';
import { SAVE_TOKEN_ITEM } from '@/features/saved-tokens/saved-token-messages';
import { TokenSheetItems } from '@/features/sheets/token-sheet-items';
import { TokenLinkItems, type CharacterLinkRequest } from '@/features/tokens/token-link-items';
import type { TokenStyle } from '@/services/table-board-commands';
import { useBoardInteraction, type BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import type { CharactersStore } from '@/stores/characters-store';
import { LAYER_GROUP_TITLE, LAYER_LABEL } from './board-messages';
import { useViewerTokenRights } from './table-token-rights';
import { TokenHiddenItems } from './token-hidden-items';
import { TokenLookItems } from './token-look-items';
import { TokenOrderItems } from './token-order-items';
import { TokenPatrolItems } from './token-patrol-items';

/** Where a token was right clicked: its id and the viewport point to open the menu at. */
export type TokenMenuRequest = Readonly<{ tokenId: string; x: number; y: number }>;

export type TokenContextMenuProps = Readonly<{
  request: TokenMenuRequest;
  board: StoreApi<BoardStore>;
  interaction: StoreApi<BoardInteractionStore>;
  /** "Aplicar condição…": the tokens it goes to. */
  onApplyCondition: (tokenIds: readonly string[]) => void;
  /** "Aparência ▸ Imagem…": the token whose image dialog opens. */
  onChangeImage: (tokenId: string) => void;
  /** "Aparência ▸ Aura…" (whoever controls the token): the token whose aura dialog opens. */
  onChangeAura: (tokenId: string) => void;
  /** "Borda redonda" on one square token with an image, and "Ajustar enquadramento…": the token
   *  whose framing dialog opens (it sends the round frame itself). */
  onFrameRound: (tokenId: string) => void;
  /** "Aparência ▸ Editar formas…": the token whose dialog opens on the Formas tab. */
  onEditForms?: (tokenId: string) => void;
  /** "Editar token…" (whoever may edit the token): the token whose dialog opens. Absent: no such item. */
  onEditToken?: (tokenId: string) => void;
  /** The master's "Personagem ▸": the table's characters, and where a link that needs a yes
   *  goes. Absent: no such group. */
  characters?: Readonly<{
    store: StoreApi<CharactersStore>;
    onConfirmLink: (request: CharacterLinkRequest) => void;
  }>;
  /** The master's "Patrulha ▸ Editar rota…": the token the patrol editor opens on. Absent: no
   *  "Patrulha ▸". */
  onEditPatrol?: (tokenId: string) => void;
  /** "Salvar na minha lista…" (whoever controls the token): the token whose save dialog opens. */
  onSaveToken?: (tokenId: string) => void;
  onClose: () => void;
}>;

export const EDIT_TOKEN_LABEL = 'Editar token…';

/** The right click on a token for whoever controls it, in three groups. The top: "Editar
 *  token…" (that token alone, for whoever may edit it, with `onEditToken`), "Aplicar
 *  condição…", "Morto", "Luz acesa" (only on a token that gives off light) and the master's
 *  "Tornar invisível" / "Tornar visível". Then the submenus, in this order: "Ficha ▸" (under a
 *  `SheetRoomProvider`, that token alone), the master's "Personagem ▸" (that token alone, with
 *  `characters`), "Aparência ▸" (`TokenLookItems`), the master's "Patrulha ▸" (with
 *  `onEditPatrol`), "Ordem ▸" (`TokenOrderItems`) and "Camada ▸". Last, "Salvar na minha lista…" (that token alone). Every item
 *  acts on the whole selection when the token is in it, or on that token alone; a submenu with
 *  nothing for the viewer does not show. Closing (a choice, Esc, a click away) tells `onClose`.
 *
 *  Example: `{menu && <TokenContextMenu request={menu} board={board} interaction={interaction} onApplyCondition={open} onChangeImage={openImage} onChangeAura={openAura} onFrameRound={openFraming} onClose={() => setMenu(null)} />}` */
export function TokenContextMenu(props: TokenContextMenuProps): React.JSX.Element | null {
  const { request, board, interaction, onClose } = props;
  const nameId = useId();
  const token = useBoard(
    board,
    (state) => state.board?.tokens.find(({ id }) => id === request.tokenId) ?? null,
  );
  const hiding = useHidingTargets(board, interaction, request.tokenId);
  if (!token) return null;
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger asChild>
        <span
          aria-hidden="true"
          className="pointer-events-none fixed size-0"
          style={{ left: request.x, top: request.y }}
        />
      </DropdownMenuTrigger>
      {/* The trigger is only an invisible anchor at the click: the menu is named by its own text,
          and focus has nowhere to go back to (taking it back would steal it from the dialog). */}
      <DropdownMenuContent
        aria-labelledby={nameId}
        align="start"
        className="min-w-48"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <span id={nameId} className="sr-only">{`Ações de ${token.name}`}</span>
        <MenuSections {...props} token={token} hiding={hiding} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

type SectionProps = TokenContextMenuProps &
  Readonly<{
    token: TokenDto;
    /** The master's targets as tokens; none for anyone else. */
    hiding: readonly TokenDto[];
  }>;

function MenuSections(props: SectionProps): React.JSX.Element {
  const { token, interaction } = props;
  const selected = useBoardInteraction(interaction, (state) => state.selectedTokenIds);
  const alone = targetIdsOf(selected, token.id).length === 1;
  const targets = (): readonly string[] =>
    targetIdsOf(interaction.getState().selectedTokenIds, token.id);
  const restyle = (style: TokenStyle): void => {
    void interaction
      .getState()
      .command((commands, scope) => commands.restyleTokens(scope, targets(), style));
  };
  const saving = alone && token.canControl && props.onSaveToken;
  return (
    <>
      <TokenPortalItem
        token={token}
        targetIds={targets()}
        board={props.board}
        interaction={interaction}
      />
      <TopItems {...props} alone={alone} targets={targets} restyle={restyle} />
      <DropdownMenuSeparator />
      <GroupItems {...props} alone={alone} targets={targets} restyle={restyle} />
      {saving && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => saving(token.id)}>{SAVE_TOKEN_ITEM}</DropdownMenuItem>
        </>
      )}
    </>
  );
}

type GroupProps = SectionProps &
  Readonly<{
    /** Whether the menu acts on this token only (not on a selection of several). */
    alone: boolean;
    /** The ids the menu acts on, read at the moment of the choice. */
    targets: () => readonly string[];
    restyle: (style: TokenStyle) => void;
  }>;

function TopItems(props: GroupProps): React.JSX.Element {
  const { token, hiding, restyle } = props;
  return (
    <>
      {props.alone && <EditTokenItem {...props} />}
      <DropdownMenuItem onSelect={() => props.onApplyCondition(props.targets())}>
        Aplicar condição…
      </DropdownMenuItem>
      <DropdownMenuCheckboxItem
        checked={token.defeated}
        onSelect={() => restyle({ defeated: !token.defeated })}
      >
        Morto
      </DropdownMenuCheckboxItem>
      {token.light && token.canControl && (
        <DropdownMenuCheckboxItem
          checked={token.lightLit}
          onSelect={() => restyle({ lightLit: !token.lightLit })}
        >
          Luz acesa
        </DropdownMenuCheckboxItem>
      )}
      {hiding.length > 0 && <TokenHiddenItems targets={hiding} interaction={props.interaction} />}
    </>
  );
}

function GroupItems(props: GroupProps): React.JSX.Element {
  const { token, board, interaction, alone, hiding } = props;
  const layerMenu = useBoardInteraction(interaction, (state) => state.canChooseLayer);
  return (
    <>
      {alone && <TokenSheetItems token={token} name={token.name} isMaster={layerMenu} />}
      {alone && layerMenu && props.characters && (
        <TokenLinkItems
          token={token}
          board={board}
          characters={props.characters.store}
          interaction={interaction}
          onConfirmLink={props.characters.onConfirmLink}
        />
      )}
      <TokenLookItems {...props} targetIds={props.targets()} onRestyle={props.restyle} />
      {hiding.length > 0 && props.onEditPatrol && (
        <TokenPatrolItems
          token={token}
          targets={hiding}
          alone={alone}
          interaction={interaction}
          onEditPatrol={props.onEditPatrol}
        />
      )}
      <TokenOrderItems board={board} interaction={interaction} targetIds={props.targets()} />
      {layerMenu && (
        <LayerGroup
          token={token}
          onChoose={(layer) => void interaction.getState().setTokensLayer(props.targets(), layer)}
        />
      )}
    </>
  );
}

// The same rule as the dock's "Editar token" (`of(token).edit`).
function EditTokenItem({ token, board, onEditToken }: GroupProps): React.JSX.Element | null {
  const rights = useViewerTokenRights(board);
  if (!onEditToken || !rights.of(token).edit) return null;
  return (
    <>
      <DropdownMenuItem onSelect={() => onEditToken(token.id)}>{EDIT_TOKEN_LABEL}</DropdownMenuItem>
      <DropdownMenuSeparator />
    </>
  );
}

// Every item acts on the selection when the token is in it, or on that token alone.
function targetIdsOf(selected: readonly string[], tokenId: string): readonly string[] {
  return selected.includes(tokenId) ? selected : [tokenId];
}

// Only the master hides, the menu's targets (`targetIdsOf`).
function useHidingTargets(
  board: StoreApi<BoardStore>,
  interaction: StoreApi<BoardInteractionStore>,
  tokenId: string,
): readonly TokenDto[] {
  const state = useBoard(board, (current) => current.board);
  const selected = useBoardInteraction(interaction, (current) => current.selectedTokenIds);
  return useMemo(() => {
    if (state?.viewer.role !== 'master') return [];
    const ids = targetIdsOf(selected, tokenId);
    return state.tokens.filter(({ id }) => ids.includes(id));
  }, [state, selected, tokenId]);
}

type LayerGroupProps = Readonly<{ token: TokenDto; onChoose: (layer: TokenLayerDto) => void }>;

function LayerGroup({ token, onChoose }: LayerGroupProps): React.JSX.Element {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>{LAYER_GROUP_TITLE}</DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <DropdownMenuRadioGroup aria-label={LAYER_GROUP_TITLE} value={token.layer}>
          {tokenLayerDto.options.map((option) => (
            <DropdownMenuRadioItem key={option} value={option} onSelect={() => onChoose(option)}>
              {LAYER_LABEL[option]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
