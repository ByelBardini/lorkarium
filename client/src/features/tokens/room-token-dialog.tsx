import type { BoardViewerDto, TokenDto, TokenFramingDto } from '@lorkarium/contracts';
import { cell } from '@lorkarium/game-core';
import { useState } from 'react';
import type { StoreApi } from 'zustand/vanilla';
import { useViewerTokenRights } from '@/features/board/table-token-rights';
import { linkedCharacterOf } from '@/lib/character-link';
import type { ViewerTokenRights } from '@/lib/token-rights-of-viewer';
import type { BoardRenderer } from '@/renderer/board-renderer';
import { assetUrlOf, type AssetsApi } from '@/services/assets-api';
import type { TableBoardCommands, BoardScope } from '@/services/table-board-commands';
import type { BoardInteractionStore } from '@/stores/board-interaction-store';
import { useBoard, type BoardStore } from '@/stores/board-store';
import { useCharacters, type CharactersStore } from '@/stores/characters-store';
import { useTablePresence, type TablePresenceStore } from '@/stores/table-presence-store';
import { TokenAuraDialog } from './token-aura-dialog';
import { TokenDialog, type TokenDialogViewer } from './token-dialog';
import { TokenFramingDialog } from './token-framing-dialog';
import { TokenImageDialog } from './token-image-dialog';
import type { TokenDialogTab, TokenPlayer } from './token-form-state';

export type RoomTokenDialogProps = Readonly<{
  scope: BoardScope;
  table: Readonly<{
    presence: StoreApi<TablePresenceStore>;
    board: StoreApi<BoardStore>;
    /** The linked token's notice names its character. */
    characters: StoreApi<CharactersStore>;
  }>;
  /** `null` for "Novo token". */
  tokenId: string | null;
  renderer: BoardRenderer | null;
  /** A new token lands on the master's active layer (a player's always on Tokens). */
  interaction: StoreApi<BoardInteractionStore>;
  commands: TableBoardCommands;
  assets: AssetsApi;
  /** The tab it opens on; `'basics'` when absent. */
  initialTab?: TokenDialogTab;
  onClose: () => void;
}>;

/** The token dialog over the confirmed board: the players of the table can control it, and a
 *  new token goes to the cell at the center of the view, on the active layer. A player opens it
 *  in her own mode (no "Visão e luz", "Excluir token" only with the room's delete key).
 *
 *  Example: `{dialog && <RoomTokenDialog scope={scope} table={table} tokenId={null} renderer={renderer} commands={commands} onClose={close} />}` */
export function RoomTokenDialog(props: RoomTokenDialogProps): React.JSX.Element | null {
  const { table, tokenId } = props;
  const token = useBoard(table.board, (state) =>
    tokenId ? (state.board?.tokens.find(({ id }) => id === tokenId) ?? null) : null,
  );
  const members = useTablePresence(table.presence, (state) => state.members);
  const characters = useCharacters(table.characters, (state) => state.characters);
  const cellDistance = useBoard(table.board, (state) => state.board?.scene.cellDistance ?? 1.5);
  const cellUnit = useBoard(table.board, (state) => state.board?.scene.cellUnit ?? 'm');
  const live = useTablePresence(table.presence, (state) => state.status === 'live');
  const boardViewer = useBoard(table.board, (state) => state.board?.viewer ?? null);
  const rights = useViewerTokenRights(table.board);
  const [placeAt] = useState(() => props.renderer?.viewCenterCell() ?? cell(0, 0));
  const [layer] = useState(() => props.interaction.getState().activeLayer);
  if (tokenId && !token) return null;
  const players: TokenPlayer[] = members
    .filter(({ role }) => role === 'player')
    .map(({ userId, name }) => ({ userId, name }));
  return (
    <TokenDialog
      scope={props.scope}
      token={token}
      placeAt={placeAt}
      layer={layer}
      players={players}
      commands={props.commands}
      assets={props.assets}
      distance={{ cellDistance, cellUnit }}
      connected={live}
      characterName={token && linkedCharacterOf(token, characters)?.name}
      viewer={dialogViewerOf(boardViewer, rights, token)}
      initialTab={props.initialTab}
      onClose={props.onClose}
    />
  );
}

function dialogViewerOf(
  viewer: BoardViewerDto | null,
  rights: ViewerTokenRights,
  token: TokenDto | null,
): TokenDialogViewer {
  if (!viewer || viewer.role === 'master') return { mode: 'master' };
  const keys = token === null ? null : rights.of(token);
  const canDelete = keys?.delete ?? false;
  return { mode: 'player', userId: viewer.userId, canDelete, canEdit: keys?.edit ?? false };
}

export type RoomTokenImageDialogProps = Readonly<{
  scope: BoardScope;
  board: StoreApi<BoardStore>;
  tokenId: string;
  commands: TableBoardCommands;
  assets: AssetsApi;
  onClose: () => void;
}>;

/** "Imagem…" of the right-click menu, over the confirmed token (gone, it closes itself).
 *
 *  Example: `{imageTokenId && <RoomTokenImageDialog scope={scope} board={board} tokenId={imageTokenId} commands={commands} assets={assets} onClose={close} />}` */
export function RoomTokenImageDialog(props: RoomTokenImageDialogProps): React.JSX.Element | null {
  const { board, tokenId, ...rest } = props;
  const token = useBoard(board, (state) => state.board?.tokens.find(({ id }) => id === tokenId));
  return token ? <TokenImageDialog token={token} {...rest} /> : null;
}

/** "Aura…" of the right-click menu, over the confirmed token (gone, it closes itself); the radius
 *  is typed in the unit of the scene.
 *
 *  Example: `{auraTokenId && <RoomTokenAuraDialog scope={scope} board={board} tokenId={auraTokenId} commands={commands} assets={assets} onClose={close} />}` */
export function RoomTokenAuraDialog(props: RoomTokenImageDialogProps): React.JSX.Element | null {
  const { board, tokenId, ...rest } = props;
  const token = useBoard(board, (state) => state.board?.tokens.find(({ id }) => id === tokenId));
  const cellDistance = useBoard(board, (state) => state.board?.scene.cellDistance ?? 1.5);
  const cellUnit = useBoard(board, (state) => state.board?.scene.cellUnit ?? 'm');
  if (!token) return null;
  return <TokenAuraDialog token={token} distance={{ cellDistance, cellUnit }} {...rest} />;
}

export type RoomTokenFramingDialogProps = Readonly<{
  board: StoreApi<BoardStore>;
  presence: StoreApi<TablePresenceStore>;
  interaction: StoreApi<BoardInteractionStore>;
  tokenId: string;
  onClose: () => void;
}>;

/** "Borda redonda" / "Ajustar enquadramento…" of the right-click menu, over the confirmed token
 *  (gone or without an image, it closes itself): "Aplicar" sends the round frame and its framing
 *  in one restyle; a refusal says why on the board's status line.
 *
 *  Example: `{framingTokenId && <RoomTokenFramingDialog board={board} presence={presence} interaction={interaction} tokenId={framingTokenId} onClose={close} />}` */
export function RoomTokenFramingDialog(
  props: RoomTokenFramingDialogProps,
): React.JSX.Element | null {
  const { board, interaction, tokenId, onClose } = props;
  const token = useBoard(board, (state) => state.board?.tokens.find(({ id }) => id === tokenId));
  const live = useTablePresence(props.presence, (state) => state.status === 'live');
  if (!token?.imageAssetId) return null;
  const apply = (framing: TokenFramingDto): void => {
    onClose();
    void interaction
      .getState()
      .command((commands, scope) =>
        commands.restyleTokens(scope, [tokenId], { frame: 'round', framing }),
      );
  };
  return (
    <TokenFramingDialog
      imageUrl={assetUrlOf(token.imageAssetId)}
      framing={token.framing}
      online={live}
      onApply={apply}
      onCancel={onClose}
    />
  );
}
