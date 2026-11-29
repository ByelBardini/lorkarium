import { describe, expect, it } from 'vitest';
import {
  pastedFormsOf,
  toTokenFormInputsPo,
  toTokenFormsDto,
} from '../../../src/modules/tokens/token-form.mapper';
import { LYRA_WOLF_FORM_ID, lyraForms, wolfForm } from '../../support/tokens-factories';

const FACE = { x: 0.5, y: 0.23, zoom: 2.2 };
const FACE_COLUMNS = { framingX: '0.5000', framingY: '0.2300', framingZoom: '2.20' };

const COPIED = lyraForms().map(({ id, name, imageAssetId, width, height, frame }) => ({
  id,
  name,
  imageAssetId,
  width,
  height,
  frame,
  framing: null,
  phases: [],
}));

describe('pastedFormsOf', () => {
  it('a copy in the wolf form shows the form at its position', () => {
    const pasted = pastedFormsOf({ forms: COPIED, activeFormId: LYRA_WOLF_FORM_ID });

    expect(pasted.forms.map(({ name }) => name)).toEqual(['Elfa', 'Lobo atroz', 'Corvo']);
    expect(pasted.forms[1]?.frame).toBe('round');
    expect(pasted.activeFormIndex).toBe(1);
  });

  it('a shown id that is not in the copied list shows no form', () => {
    const otherId = '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

    expect(pastedFormsOf({ forms: COPIED, activeFormId: otherId }).activeFormIndex).toBeNull();
  });

  it('a paste without forms (an older client) has none and shows none', () => {
    expect(pastedFormsOf({})).toEqual({ forms: [], activeFormIndex: null });
  });
});

describe('the framing of a form', () => {
  it('a form saved with a framing reaches the privileged with it', () => {
    const [wolf] = toTokenFormsDto([wolfForm(FACE_COLUMNS)], 'privileged');

    expect(wolf?.framing).toEqual(FACE);
  });

  it('a form saved without a framing reaches the privileged with framing null', () => {
    const [wolf] = toTokenFormsDto([wolfForm()], 'privileged');

    expect(wolf?.framing).toBeNull();
  });

  it('a form sent with a framing is saved in the three columns, and null clears them', () => {
    const [sent] = toTokenFormsDto([wolfForm()], 'privileged');
    if (!sent) throw new Error('expected the wolf form, got none');

    const [framed] = toTokenFormInputsPo([{ ...sent, framing: FACE }]);
    const [cleared] = toTokenFormInputsPo([{ ...sent, framing: null }]);

    expect(framed).toMatchObject(FACE_COLUMNS);
    expect(framed).not.toHaveProperty('framing');
    expect(cleared).toMatchObject({ framingX: null, framingY: null, framingZoom: null });
  });

  it('a pasted copy keeps the framing of each form', () => {
    const forms = COPIED.map((form) =>
      form.id === LYRA_WOLF_FORM_ID ? { ...form, framing: FACE } : form,
    );

    const pasted = pastedFormsOf({ forms, activeFormId: LYRA_WOLF_FORM_ID });

    expect(pasted.forms[1]).toMatchObject(FACE_COLUMNS);
    expect(pasted.forms[0]).toMatchObject({ framingX: null, framingY: null, framingZoom: null });
  });
});
