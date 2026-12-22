import type { PortalContentDto, PortalDto } from '@lorkarium/contracts';
import { portalArea, type PortalPair } from '@lorkarium/game-core';
import type { PortalContentPo, PortalPo } from './portals.po';

/** Portal row → the pair as the masters (and, unless it is hidden, everyone) see it.
 *
 *  Example: `toPortalDto(row).a // { col: 3, row: 4, width: 2, height: 1, imageAssetId: null }` */
export function toPortalDto(row: PortalPo): PortalDto {
  return { id: row.id, ...toPortalContentDto(row), hidden: row.hidden };
}

/** Portal row → what the master set on it: what the undo's `expect` is compared with.
 *
 *  Example: `rules.requireContent(row.id, command.expect, toPortalContentDto(row))` */
export function toPortalContentDto(row: PortalContentPo): PortalContentDto {
  return {
    name: row.name,
    color: row.color,
    a: {
      col: row.aCol,
      row: row.aRow,
      width: row.aWidth,
      height: row.aHeight,
      imageAssetId: row.aImageAssetId,
    },
    b: {
      col: row.bCol,
      row: row.bRow,
      width: row.bWidth,
      height: row.bHeight,
      imageAssetId: row.bImageAssetId,
    },
  };
}

/** Portal row → the two linked areas the crossing rule reads.
 *
 *  Example: `touchedPortal(token, [toPortalPair(row)])` */
export function toPortalPair(row: PortalPo): PortalPair {
  const { aCol, aRow, aWidth, aHeight, bCol, bRow, bWidth, bHeight } = row;
  return {
    id: row.id,
    a: portalArea({ col: aCol, row: aRow, width: aWidth, height: aHeight }),
    b: portalArea({ col: bCol, row: bRow, width: bWidth, height: bHeight }),
  };
}

/** A content as sent → the columns to save.
 *
 *  Example: `daos.portals.insert({ sceneId, hidden, ...toPortalContentPo(command.portal) })` */
export function toPortalContentPo({ name, color, a, b }: PortalContentDto): PortalContentPo {
  return {
    name,
    color,
    aCol: a.col,
    aRow: a.row,
    aWidth: a.width,
    aHeight: a.height,
    aImageAssetId: a.imageAssetId,
    bCol: b.col,
    bRow: b.row,
    bWidth: b.width,
    bHeight: b.height,
    bImageAssetId: b.imageAssetId,
  };
}
