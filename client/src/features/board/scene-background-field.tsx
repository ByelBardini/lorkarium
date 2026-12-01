import type { AssetDto, SceneBackgroundDto } from '@lorkarium/contracts';
import { ImagePicker } from '@/components/image-picker';
import type { AssetsApi } from '@/services/assets-api';

export type SceneBackgroundFieldProps = Readonly<{
  campaignId: string;
  assets: AssetsApi;
  background: SceneBackgroundDto | null;
  /** The grid is past the owner's plan: the image stays as it is. */
  disabled?: boolean;
  onBackground: (asset: AssetDto | null) => void;
}>;

/** The background image of the scene, with the large preview (the map is what the master looks
 *  at); the lock of its proportion lives beside the cells, in `SceneSizeFields`.
 *
 *  Example: `<SceneBackgroundField campaignId={id} assets={assets} background={bg} onBackground={choose} />` */
export function SceneBackgroundField(props: SceneBackgroundFieldProps): React.JSX.Element {
  const { campaignId, assets, background, disabled, onBackground } = props;
  return (
    <ImagePicker
      campaignId={campaignId}
      purpose="background"
      assets={assets}
      value={background?.assetId ?? null}
      onChange={onBackground}
      label="Imagem de fundo"
      removeLabel="Remover fundo"
      preview="large"
      disabled={disabled}
    />
  );
}
