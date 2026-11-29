import { PLAN_LIMITS, type BarPhaseDto, type PlanLimits } from '@lorkarium/contracts';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { BarPhasesEditor, NO_MAIN_BAR_HINT } from '@/features/tokens/bar-phases-editor';
import { AccountPlanContext, TablePlanLimitsContext } from '@/features/plans/use-plan-limits';
import type { AccountLimits } from '@/stores/session-store';
import { AssetsApiFake, LYRA_PORTRAIT } from '../../support/assets-api-fake';
import { VHARN } from '../../support/campaigns-api-fake';

const HURT_ID = '5b6c7d8e-9f0a-4b1c-8d2e-3f4a5b6c7d8e';

type HarnessProps = Readonly<{
  initial?: BarPhaseDto[];
  table?: PlanLimits;
  account?: AccountLimits;
  hasMainBar?: boolean;
  saved?: (phases: BarPhaseDto[]) => void;
}>;

function accountOf(plan: AccountLimits['plan']): AccountLimits {
  return { plan, limits: PLAN_LIMITS[plan], customization: plan !== 'free' };
}

function Harness(props: HarnessProps): React.JSX.Element {
  const [phases, setPhases] = useState<BarPhaseDto[]>(props.initial ?? []);
  const assets = new AssetsApiFake();
  return (
    <AccountPlanContext.Provider value={props.account ?? accountOf('lenda')}>
      <TablePlanLimitsContext.Provider value={props.table ?? PLAN_LIMITS.lenda}>
        <BarPhasesEditor
          title="Fases da barra principal"
          phases={phases}
          savedCount={props.initial?.length ?? 0}
          hasMainBar={props.hasMainBar ?? true}
          error={undefined}
          images={{ campaignId: VHARN.id, assets }}
          onChange={(next) => {
            setPhases(next);
            props.saved?.(next);
          }}
        />
      </TablePlanLimitsContext.Provider>
    </AccountPlanContext.Provider>
  );
}

describe('BarPhasesEditor', () => {
  it('"Nova fase" adds "até 50%", and an image sent becomes the image of the phase', async () => {
    const changes: BarPhaseDto[][] = [];
    render(<Harness saved={(phases) => changes.push(phases)} />);

    await userEvent.click(screen.getByRole('button', { name: 'Nova fase' }));
    const file = new File(['png'], 'ferido.png', { type: 'image/png' });
    await userEvent.upload(screen.getByLabelText('Arquivo da imagem da fase'), file);

    expect(screen.getByLabelText('Até (%)')).toHaveValue('50');
    expect(changes.at(-1)).toEqual([{ upTo: 50, imageAssetId: LYRA_PORTRAIT.id }]);
    expect(screen.getByText('até 50%')).toBeInTheDocument();
  });

  it('each phase reads its band, highest first', () => {
    const initial = [
      { upTo: 75, imageAssetId: HURT_ID },
      { upTo: 30, imageAssetId: HURT_ID },
    ];
    render(<Harness initial={initial} />);

    expect(screen.getByText('31% a 75%')).toBeInTheDocument();
    expect(screen.getByText('até 30%')).toBeInTheDocument();
  });

  it('removing a phase takes it out of the list', async () => {
    const changes: BarPhaseDto[][] = [];
    render(
      <Harness initial={[{ upTo: 40, imageAssetId: HURT_ID }]} saved={(p) => changes.push(p)} />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Remover fase até 40%' }));

    expect(changes.at(-1)).toEqual([]);
  });

  it('a token without bars explains why and offers no new phase', () => {
    render(<Harness hasMainBar={false} />);

    expect(screen.getByText(NO_MAIN_BAR_HINT)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova fase' })).toBeDisabled();
  });

  it('a Grátis table with a Grátis master locks "Nova fase" behind the plan', () => {
    render(<Harness table={PLAN_LIMITS.free} account={accountOf('free')} />);

    expect(screen.getByText('0 de 0')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova fase' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('an Apoiador at a Grátis table gets 2 phases of its own', () => {
    render(<Harness table={PLAN_LIMITS.free} account={accountOf('apoiador')} />);

    expect(screen.getByText('0 de 2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nova fase' })).toBeEnabled();
  });

  it('the percent takes only digits and stops at 100', async () => {
    const changes: BarPhaseDto[][] = [];
    render(
      <Harness initial={[{ upTo: 40, imageAssetId: HURT_ID }]} saved={(p) => changes.push(p)} />,
    );
    const field = screen.getByLabelText('Até (%)');

    await userEvent.clear(field);
    await userEvent.type(field, '1a5');

    expect(changes.at(-1)?.[0]?.upTo).toBe(15);
    await userEvent.type(field, '9');
    expect(changes.at(-1)?.[0]?.upTo).toBe(100);
  });
});

describe('BarPhasesEditor, the names of the controls', () => {
  // Regression: the slider was "Até (%), arrastar", and a label lookup by part of the name (the
  // e2e, a screen reader's list) found two controls for "Até (%)" (CI of 2026-11-29).
  it('only the typed field answers to "Até (%)"; the slider has a name of its own', () => {
    render(<Harness initial={[{ upTo: 40, imageAssetId: HURT_ID }]} />);

    expect(screen.getAllByLabelText(/Até \(%\)/)).toHaveLength(1);
    expect(screen.getByRole('slider', { name: 'Arrastar a porcentagem' })).toBeInTheDocument();
  });
});
