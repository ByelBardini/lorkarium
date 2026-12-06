import { describe, expect, it } from 'vitest';
import DownloadPanel from '@/components/download-panel.astro';
import { landingCopy } from '@/copy/landing-copy';
import { renderAstro } from '../support/render-astro';

function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('DownloadPanel', () => {
  it('titles the download section plainly, keeping the #baixar id', async () => {
    const panel = await renderAstro(DownloadPanel);

    expect(textOf(panel.querySelector('section#baixar h2'))).toBe('Baixe e jogue');
  });

  it('says it is free and also runs in the browser, on Mac and Linux too', async () => {
    const panel = await renderAstro(DownloadPanel);

    const paragraphs = [...panel.querySelectorAll('#baixar p')].map(textOf);
    expect(paragraphs).toContain(
      'Grátis, com planos pagos opcionais. Também roda no navegador, inclusive no Mac e no Linux.',
    );
  });

  it('tells the three steps in one line, without numbers', async () => {
    const panel = await renderAstro(DownloadPanel);

    const paragraphs = [...panel.querySelectorAll('#baixar p')].map(textOf);
    expect(paragraphs).toContain(
      'Crie a conta pelo e-mail, crie a mesa e passe o código para o grupo.',
    );
    expect(panel.querySelector('#baixar ol')).toBeNull();
  });

  it('offers the download and the sign-up in the app', async () => {
    const panel = await renderAstro(DownloadPanel);

    expect(panel.querySelector('#baixar a[data-download-cta]')).not.toBeNull();
    const signUp = [...panel.querySelectorAll('#baixar a')].find(
      (link) => textOf(link) === 'Criar conta',
    );
    expect(signUp?.getAttribute('href')).toBe('https://mesa.lorkarium.test/sign-up');
  });

  it('lists the four requirements in a <dl>', async () => {
    const panel = await renderAstro(DownloadPanel);

    const terms = [...panel.querySelectorAll('#baixar dl dt')].map(textOf);
    const values = [...panel.querySelectorAll('#baixar dl dd')].map(textOf);
    expect(terms).toEqual(landingCopy.requirements.map((requirement) => requirement.label));
    expect(values).toEqual(landingCopy.requirements.map((requirement) => requirement.value));
  });

  it('carries no glyph numeral, italic, display font or scroll reveal', async () => {
    const panel = await renderAstro(DownloadPanel);

    const html = panel.body.innerHTML;
    expect(panel.body.textContent).not.toContain('✦');
    expect(panel.querySelector('#baixar em')).toBeNull();
    expect(html).not.toContain('font-display');
    expect(panel.querySelector('[data-reveal]')).toBeNull();
  });

  it('sits on the page colour by default, as in the guides', async () => {
    const panel = await renderAstro(DownloadPanel);

    expect(panel.querySelector('section#baixar')?.classList.contains('bg-band')).toBe(false);
  });

  it('darkens into the band when the home asks for it', async () => {
    const panel = await renderAstro(DownloadPanel, { props: { tone: 'band' } });

    expect(panel.querySelector('section#baixar')?.classList.contains('bg-band')).toBe(true);
  });
});
