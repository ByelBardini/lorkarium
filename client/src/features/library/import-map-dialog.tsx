import { SCENE_NAME_MAX_LENGTH } from '@lorkarium/contracts';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { LORKARIUM_MAP_FILE_EXTENSION } from '@/lib/lorkarium-map-file';
import { mapContentLines } from './library-messages';
import { sceneNameOf, type PendingSceneImport, type SceneImporter } from './use-scene-import';

type SceneImportProps = Readonly<{
  importer: SceneImporter;
  live: boolean;
  /** The name of a folder (`null` = the root). */
  folderNameOf: (folderId: string | null) => string;
}>;

/** The hidden file input, the refusal of a bad file and the confirmation of a good one.
 *
 *  Example: `<SceneImport importer={importer} live={live} folderNameOf={nameOf} />` */
export function SceneImport({ importer, live, folderNameOf }: SceneImportProps) {
  const { attachInput, readFile, problem, pending } = importer;
  return (
    <>
      <input
        ref={attachInput}
        type="file"
        accept={LORKARIUM_MAP_FILE_EXTENSION}
        aria-label="Arquivo de mapa do Daidalos"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          void readFile(event.target.files?.[0]);
          // The same file picked twice must fire `change` again.
          event.target.value = '';
        }}
      />
      {problem && (
        <p role="alert" className="shrink-0 px-6 py-2 text-sm text-destructive-text">
          {problem}
        </p>
      )}
      {pending && (
        <ImportMapDialog
          importer={importer}
          pending={pending}
          live={live}
          destination={folderNameOf(pending.folderId)}
        />
      )}
    </>
  );
}

type DialogProps = Readonly<{
  importer: SceneImporter;
  pending: PendingSceneImport;
  live: boolean;
  destination: string;
}>;

function ImportMapDialog({ importer, pending, live, destination }: DialogProps) {
  const nameId = useId();
  const [name, setName] = useState(sceneNameOf(pending.map.name));
  const blocked = name.trim() === '' || !live || importer.sending;
  return (
    <Dialog open onOpenChange={(open) => !open && !importer.sending && importer.cancel()}>
      <DialogContent>
        <DialogTitle>Importar mapa do Daidalos</DialogTitle>
        <DialogDescription>Cria um grid novo e privado na pasta “{destination}”.</DialogDescription>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!blocked) void importer.confirm(name.trim());
          }}
        >
          <label htmlFor={nameId}>Nome do grid</label>
          <Input
            id={nameId}
            maxLength={SCENE_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <ul aria-label="O que vem no arquivo" className="text-sm tabular-nums">
            {mapContentLines(pending.map).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {importer.sendError && (
            <p role="alert" className="text-sm text-destructive-text">
              {importer.sendError}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={importer.sending}
              onClick={importer.cancel}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={blocked}>
              {importer.sending ? 'Importando…' : 'Importar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
