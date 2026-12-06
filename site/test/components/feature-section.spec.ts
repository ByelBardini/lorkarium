import { describe, expect, it } from 'vitest';
import FeatureLines from '@/components/feature-lines.astro';
import FeatureSection from '@/components/feature-section.astro';
import { sectionById } from '@/copy/landing-copy';
import { renderAstro } from '../support/render-astro';

const FIGURE_SLOT = '<img src="/mapa.png" alt="O mapa da mesa">';
const LINES_SLOT = '<ul><li>Uma frase.</li></ul>';
// Node.DOCUMENT_POSITION_FOLLOWING: the spec runs in the Node environment, without the DOM globals.
const DOCUMENT_POSITION_FOLLOWING = 4;

async function renderSection(props: Record<string, unknown>): Promise<Document> {
  return renderAstro(FeatureSection, {
    props,
    slots: { default: LINES_SLOT, figure: FIGURE_SLOT },
  });
}

function figureOf(page: Document): HTMLElement | null {
  return page.querySelector('section figure');
}

describe('FeatureSection', () => {
  it('opens a section with the anchor of its id', async () => {
    const page = await renderSection({ id: 'mapa' });

    expect(page.querySelectorAll('section#mapa')).toHaveLength(1);
  });

  it('titles the section with the h2 of its catalog entry', async () => {
    const page = await renderSection({ id: 'mapa' });

    expect(page.querySelector('section#mapa h2')?.textContent?.trim()).toBe(
      sectionById('mapa').title,
    );
  });

  it('puts the lead of the catalog in a paragraph', async () => {
    const page = await renderSection({ id: 'combate' });

    const paragraphs = [...page.querySelectorAll('section p')].map((p) => p.textContent?.trim());
    expect(paragraphs).toContain(sectionById('combate').lead);
  });

  it('wraps the figure slot in a figure element', async () => {
    const page = await renderSection({ id: 'mapa' });

    expect(figureOf(page)?.querySelector('img')?.getAttribute('alt')).toBe('O mapa da mesa');
  });

  it('places the lines slot outside the figure', async () => {
    const page = await renderSection({ id: 'mapa' });

    const line = [...page.querySelectorAll('section li')].find(
      (li) => li.textContent === 'Uma frase.',
    );
    expect(line?.closest('figure')).toBeNull();
  });

  it.each(['right', 'left'])(
    'keeps the text before the figure in the DOM on the %s',
    async (side) => {
      const page = await renderSection({ id: 'mapa', side });

      const heading = page.querySelector('section h2');
      const figure = figureOf(page);
      expect(heading && figure && heading.compareDocumentPosition(figure)).toBe(
        DOCUMENT_POSITION_FOLLOWING,
      );
    },
  );

  it('shows the figure after the text by default, in a 5fr / 7fr grid', async () => {
    const page = await renderSection({ id: 'mapa' });

    expect(figureOf(page)?.className).not.toMatch(/order-/);
    expect(figureOf(page)?.parentElement?.className).toContain(
      'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]',
    );
  });

  it('moves the figure before the text by the grid order on the left side', async () => {
    const page = await renderSection({ id: 'mapa', side: 'left' });

    expect(figureOf(page)?.className).toContain('lg:order-first');
    expect(figureOf(page)?.parentElement?.className).toContain(
      'lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]',
    );
  });

  it('darkens the band tone', async () => {
    const page = await renderSection({ id: 'grupo', tone: 'band' });

    expect(page.querySelector('section#grupo')?.classList.contains('bg-band')).toBe(true);
  });

  it('keeps the page colour on the page tone', async () => {
    const page = await renderSection({ id: 'grupo', tone: 'page' });

    expect(page.querySelector('section#grupo')?.classList.contains('bg-band')).toBe(false);
  });

  it('has no numeral, icon, scroll reveal, italic or display font', async () => {
    const page = await renderSection({ id: 'preparar', side: 'left', tone: 'band' });

    expect(page.body.querySelector('[aria-hidden="true"], svg, em, [data-reveal]')).toBeNull();
    expect(page.body.innerHTML).not.toContain('font-display');
  });
});

describe('FeatureLines', () => {
  const LINES = ['Primeira frase.', 'Segunda frase.', 'Terceira frase.'];

  it('lists one item per sentence, with the plain text', async () => {
    const page = await renderAstro(FeatureLines, { props: { lines: LINES, sectionId: 'mapa' } });

    const items = [...page.querySelectorAll('ul > li')].map((li) => li.textContent?.trim());
    expect(items).toEqual(LINES);
  });

  it('separates the sentences with a thin rule above and below the list', async () => {
    const page = await renderAstro(FeatureLines, { props: { lines: LINES, sectionId: 'mapa' } });

    expect(page.querySelector('ul')?.className).toMatch(/border-t.*border-b|border-b.*border-t/);
  });

  it('has no heading, icon or numeral in a line', async () => {
    const page = await renderAstro(FeatureLines, { props: { lines: LINES, sectionId: 'mapa' } });

    const list = page.querySelector('ul');
    expect(list?.querySelector('h3, svg, [aria-hidden="true"], em')).toBeNull();
    expect([...(list?.querySelectorAll('li') ?? [])].map((li) => li.children.length)).toEqual([
      0, 0, 0,
    ]);
  });

  it('refuses an empty list, naming the section', async () => {
    await expect(
      renderAstro(FeatureLines, { props: { lines: [], sectionId: 'grupo' } }),
    ).rejects.toThrow(/"grupo".*ao menos uma frase/);
  });
});
