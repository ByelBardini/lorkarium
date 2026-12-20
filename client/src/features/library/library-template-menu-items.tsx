import type { SheetTemplateSummaryDto } from '@lorkarium/contracts';
import { ContextMenuItem, ContextMenuSeparator } from '@/components/ui/context-menu';
import { DeleteConfirmDialog } from './delete-scene-dialog';
import { useLibraryPlanGates } from './library-plan-gates';
import type { MenuActions, TreeMaster } from './library-tree-menu';
import { PlanGatedMenuItem } from './menu-plan-hint';

type CreateItemsProps = Readonly<{ master: TreeMaster; folderId: string | null }>;

/** What the root and a folder offer to create: "Novo item" there, or a `.lksheet` or `.lkmap`
 *  read into it.
 *
 *  Example: `<CreateItems master={master} folderId={folder.id} />` */
export function CreateItems({ master, folderId }: CreateItemsProps) {
  const { sheetTemplate: templateGate, mapImport: mapGate } = useLibraryPlanGates();
  return (
    <>
      <ContextMenuItem disabled={!master.live} onSelect={() => master.createItem(folderId)}>
        Criar novo item
      </ContextMenuItem>
      {master.importSheetTemplate && (
        <>
          <ContextMenuSeparator />
          <PlanGatedMenuItem
            gate={templateGate}
            disabled={!master.live}
            onSelect={() => master.importSheetTemplate?.(folderId)}
          >
            Importar modelo…
          </PlanGatedMenuItem>
        </>
      )}
      {master.importMap && (
        <PlanGatedMenuItem
          gate={mapGate}
          disabled={!master.live}
          onSelect={() => master.importMap?.(folderId)}
        >
          Importar mapa do Daidalos…
        </PlanGatedMenuItem>
      )}
    </>
  );
}

/** The menu over a sheet template in the tree.
 *
 *  Example: `<TemplateItems {...props} template={template} />` */
export function TemplateItems(
  props: MenuActions & Readonly<{ template: SheetTemplateSummaryDto }>,
) {
  const { master, template } = props;
  return (
    <>
      {master.exportSheetTemplate && (
        <ContextMenuItem
          disabled={!master.live}
          onSelect={() => master.exportSheetTemplate?.(template.id)}
        >
          Exportar modelo
        </ContextMenuItem>
      )}
      <ContextMenuItem
        variant="destructive"
        disabled={!master.live}
        onSelect={() => props.setTask({ kind: 'deleteTemplate', template })}
      >
        Excluir modelo
      </ContextMenuItem>
    </>
  );
}

type TemplateTaskProps = Readonly<{
  master: TreeMaster;
  template: SheetTemplateSummaryDto;
  onClose: () => void;
}>;

/** Asks before deleting a template; the server refuses one still tied to sheets.
 *
 *  Example: `<DeleteTemplateTask master={master} template={template} onClose={close} />` */
export function DeleteTemplateTask({ master, template, onClose }: TemplateTaskProps) {
  return (
    <DeleteConfirmDialog
      title={`Excluir ${template.name}?`}
      description="O código do modelo some para todos os mestres. Um modelo ligado a fichas não pode ser excluído."
      onClose={onClose}
      onConfirm={() =>
        void master.submit({ intent: 'removeSheetTemplate', templateId: template.id })
      }
    />
  );
}
