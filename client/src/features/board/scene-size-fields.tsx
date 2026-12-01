import type { AssetDto, SceneBackgroundDto } from '@lorkarium/contracts';
import { SwitchField } from '@/components/switch-field';
import type { AssetsApi } from '@/services/assets-api';
import type { GridForm, GridFormErrors } from './grid-form';
import { SceneBackgroundField } from './scene-background-field';
import { SceneNumberField } from './scene-number-field';

export type SceneSizeFieldsProps = Readonly<{
  campaignId: string;
  assets: AssetsApi;
  form: GridForm;
  errors: GridFormErrors;
  background: SceneBackgroundDto | null;
  /** "Manter proporção da imagem": the cells follow the image; off, the image stretches. */
  locked: boolean;
  /** The grid is past the owner's plan. */
  disabled: boolean;
  onBackground: (asset: AssetDto | null) => void;
  onLocked: (locked: boolean) => void;
  onChange: (form: GridForm) => void;
}>;

/** The "Fundo e tamanho" tab: the large preview of the image on the left; on the right the lock
 *  of its proportion (only with an image) and the width and height in cells.
 *
 *  Example: `<SceneSizeFields campaignId={id} assets={assets} form={form} errors={errors} background={bg} locked={locked} disabled={false} onBackground={choose} onLocked={setLocked} onChange={change} />` */
export function SceneSizeFields(props: SceneSizeFieldsProps): React.JSX.Element {
  const { form, errors, background, disabled, onChange } = props;
  return (
    <div className="grid gap-6 sm:grid-cols-[minmax(0,1fr)_14rem]">
      <SceneBackgroundField
        campaignId={props.campaignId}
        assets={props.assets}
        background={background}
        disabled={disabled}
        onBackground={props.onBackground}
      />
      <div className="flex flex-col gap-4">
        {background && (
          <SwitchField
            label="Manter proporção da imagem"
            hint="A altura acompanha a largura pela forma da imagem."
            checked={props.locked}
            disabled={disabled}
            onCheckedChange={props.onLocked}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <SceneNumberField
            label="Largura (casas)"
            kind="numeric"
            value={form.widthCells}
            error={errors.widthCells}
            onChange={(widthCells) => onChange({ ...form, widthCells })}
          />
          <SceneNumberField
            label="Altura (casas)"
            kind="numeric"
            value={form.heightCells}
            error={errors.heightCells}
            onChange={(heightCells) => onChange({ ...form, heightCells })}
          />
        </div>
      </div>
    </div>
  );
}
