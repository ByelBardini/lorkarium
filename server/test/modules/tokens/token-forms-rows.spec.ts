import { describe, expect, it } from 'vitest';
import { formRowsOf } from '../../../src/modules/tokens/token-forms.dao';
import { LYRA_WOLF_FORM_ID, wolfForm } from '../../support/tokens-factories';

describe('formRowsOf', () => {
  it('a form read back from a token reaches its new holder without the old tokenId nor position', () => {
    const readBack = wolfForm({ position: 5 });

    const [row] = formRowsOf([readBack]);

    expect(row).not.toHaveProperty('tokenId');
    expect(row).toMatchObject({ position: 0, name: 'Lobo atroz', frame: 'round' });
  });

  it('keeps the id it had when listed as kept, and its framing columns as they came', () => {
    const framed = wolfForm({ framingX: '0.4000', framingY: '0.6000', framingZoom: '1.50' });

    const [row] = formRowsOf([framed], new Set([LYRA_WOLF_FORM_ID]));

    expect(row).toMatchObject({ id: LYRA_WOLF_FORM_ID, framingX: '0.4000', framingZoom: '1.50' });
  });
});
