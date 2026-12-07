import { render, screen } from '@testing-library/react';
import { PLAN_LIMITS, type CustomDiceCatalogDto, type PlanLimits } from '@lorkarium/contracts';
import type { CustomDiceLink } from '@/features/custom-dice/custom-dice-link';
import { CustomDiceCatalogPage } from '@/features/custom-dice/custom-dice-page';
import { TablePlanLimitsContext } from '@/features/plans/use-plan-limits';
import { customDiceStoreOf } from '@/stores/custom-dice-store';
import { AssetsApiFake } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';
import {
  CustomDiceApiFake,
  CustomDiceEventsFake,
  vharnCatalog,
} from '../../support/custom-dice-fakes';

export type CatalogSetup = Readonly<{
  /** What the list answers; VHARN's Sucesso, Falha, Fate and Lork by default. */
  catalog?: CustomDiceCatalogDto;
  /** The table's limits in force; Lenda (20 dice) by default, `null` = not known. */
  limits?: PlanLimits | null;
  online?: boolean;
  /** Scripts the API before the page asks for the list. */
  script?: (api: CustomDiceApiFake) => void;
}>;

/** The page "Dados da mesa" of VHARN over fakes: the list answers `catalog`, the writes answer
 *  what the test scripts on `api.answers`, the uploads go to `assets`.
 *
 *  Example: `const { api } = renderCustomDice({ limits: PLAN_LIMITS.narrador })` */
export function renderCustomDice(setup: CatalogSetup = {}) {
  const api = new CustomDiceApiFake();
  const events = new CustomDiceEventsFake();
  const assets = new AssetsApiFake();
  api.catalogs.set(VHARN.id, setup.catalog ?? vharnCatalog());
  setup.script?.(api);
  const store = customDiceStoreOf({ api, events }, VHARN.id);
  const linkOf = (online: boolean): CustomDiceLink => ({
    campaignId: VHARN.id,
    store,
    api,
    assets,
    online,
  });
  const limits = setup.limits === undefined ? PLAN_LIMITS.lenda : setup.limits;
  const page = (online: boolean): React.JSX.Element => (
    <TablePlanLimitsContext value={limits}>
      <CustomDiceCatalogPage link={linkOf(online)} />
    </TablePlanLimitsContext>
  );
  const view = render(page(setup.online ?? true));
  const goOnline = (online: boolean): void => view.rerender(page(online));
  return { api, events, assets, store, goOnline };
}

/** The card of a die on the page; found under an open sheet too (Radix hides the rest). */
export function dieCard(name: string): HTMLElement {
  return screen.getByRole('button', { name: `Editar ${name}`, hidden: true });
}

/** The editor sheet, named "Editar X" or "Novo dado". */
export function dieSheet(name: string): HTMLElement {
  return screen.getByRole('dialog', { name });
}
