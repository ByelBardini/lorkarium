import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FaceChip } from '@/features/custom-dice/face-chip';
import { FALHA, FALHA_ID, FATE, LORK, SUCESSO, SUCESSO_ID } from '../../support/custom-dice-fakes';

const SYMBOLS = [SUCESSO, FALHA];

describe('FaceChip', () => {
  it('a simple face wears the color of its symbol', () => {
    render(<FaceChip face={LORK.faces[2]!} symbols={SYMBOLS} />);
    expect(screen.getByTitle('Falha')).toHaveStyle({ background: '#7c3aed' });
  });

  it('a mixed face is split on the diagonal between the colors of its two options', () => {
    render(<FaceChip face={LORK.faces[3]!} symbols={SYMBOLS} />);
    // jsdom writes the hex colors back as rgb().
    expect(screen.getByTitle('Sucesso ou Falha').style.background).toBe(
      'linear-gradient(135deg, rgb(224, 178, 92) 50%, rgb(124, 58, 237) 50%)',
    );
  });

  it('a face giving two symbols at once wears both, in bands by their weight', () => {
    const symbols = [
      { symbolId: SUCESSO_ID, count: 2 },
      { symbolId: FALHA_ID, count: 1 },
    ];
    const face = { label: '4', imageAssetId: null, options: [{ symbols, value: null }] };
    render(<FaceChip face={face} symbols={SYMBOLS} />);
    expect(screen.getByTitle('2 Sucesso + Falha').style.background).toBe(
      'linear-gradient(135deg, rgb(224, 178, 92) 59.18%, rgb(124, 58, 237) 59.18%)',
    );
  });

  it('a face giving 2 of a symbol shows ×2 in the corner, beside its label', () => {
    render(<FaceChip face={{ ...LORK.faces[1]!, label: 'B' }} symbols={SYMBOLS} />);
    expect(screen.getByTitle('2 Sucesso')).toHaveTextContent('B×2');
  });

  it('a face that hides its count shows only its label, even giving 2', () => {
    render(
      <FaceChip face={{ ...LORK.faces[1]!, label: 'x2', hidesCount: true }} symbols={SYMBOLS} />,
    );
    expect(screen.getByTitle('2 Sucesso')).toHaveTextContent(/^x2$/);
  });

  it('a face with no symbol shows no count', () => {
    render(<FaceChip face={FATE.faces[0]!} symbols={SYMBOLS} />);
    expect(screen.getByTitle('Vale 1')).toHaveTextContent(/^\+$/);
  });
});
