import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { landingCopy } from '@/copy/landing-copy';
import IndexPage from '@/pages/index.astro';
import { renderAstro } from '../support/render-astro';

const INDEX_SOURCE = readFileSync(
  fileURLToPath(new URL('../../src/pages/index.astro', import.meta.url)),
  'utf8',
);

const FEATURE_SECTION_IDS = ['preparar', 'mapa', 'combate', 'dados', 'grupo'] as const;

// The capture each feature section shows, by the file name Astro keeps in the generated URL.
const CAPTURE_OF_SECTION: Record<(typeof FEATURE_SECTION_IDS)[number], readonly string[]> = {
  preparar: ['preparar'],
  mapa: ['mapa'],
  combate: ['combate'],
  dados: ['dice', 'chat'],
  grupo: ['grupo'],
};

function imageSourcesOf(section: Element): string[] {
  // In dev the image endpoint carries the file path URL-encoded in `href`.
  return [...section.querySelectorAll('img, source')].map((node) =>
    decodeURIComponent(`${node.getAttribute('src') ?? ''} ${node.getAttribute('srcset') ?? ''}`),
  );
}

function sectionOf(page: Document, id: string): Element {
  const section = page.getElementById(id);
  if (section === null)
    throw new Error(`No #${id} on the landing; expected a <section id="${id}">`);
  return section;
}

function lineTextsOf(page: Document): string[] {
  return [...page.querySelectorAll('li')].map((item) => item.textContent?.trim() ?? '');
}

describe('the landing page', () => {
  it('renders in pt-BR with the product title', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.documentElement.lang).toBe('pt-BR');
    expect(page.title).toBe('Lorkarium · Mapas e combate para o seu RPG');
  });

  it('has exactly one h1', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.querySelectorAll('h1')).toHaveLength(1);
  });

  it('shows the LORKARIUM wordmark', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.body.textContent).toContain('LORKARIUM');
  });

  it('puts the hero, the five feature sections, the download and the questions in order', async () => {
    const page = await renderAstro(IndexPage);

    const ids = [...page.querySelectorAll('section[id]')].map((section) => section.id);
    expect(ids).toEqual([
      'topo',
      'preparar',
      'mapa',
      'combate',
      'dados',
      'grupo',
      'baixar',
      'perguntas',
    ]);
  });

  it('keeps the #chat anchor inside the dice and chat section, holding the chat lines', async () => {
    const page = await renderAstro(IndexPage);

    const chat = page.getElementById('chat');
    expect(chat?.closest('section')?.id).toBe('dados');
    expect(
      [...(chat?.querySelectorAll('li') ?? [])].map((item) => item.textContent?.trim()),
    ).toEqual(landingCopy.sections.find((section) => section.id === 'dados')?.chatLines);
  });

  it('has a target for every in-page anchor', async () => {
    const page = await renderAstro(IndexPage);

    const anchors = [...page.querySelectorAll('a[href]')]
      .map((link) => link.getAttribute('href') ?? '')
      .filter((href) => /^\/?#/.test(href))
      .map((href) => href.replace(/^\/?#/, ''));
    const missing = anchors.filter((id) => page.getElementById(id) === null);
    expect(anchors.length).toBeGreaterThan(0);
    expect(missing).toEqual([]);
  });

  it('alternates the page colour and the band from the first section to the download', async () => {
    const page = await renderAstro(IndexPage);

    const ids = ['preparar', 'mapa', 'combate', 'dados', 'grupo', 'baixar', 'perguntas'];
    const tones = ids.map((id) =>
      sectionOf(page, id).classList.contains('bg-band') ? 'band' : 'page',
    );
    expect(tones).toEqual(['page', 'band', 'page', 'band', 'page', 'band', 'page']);
  });

  it.each(FEATURE_SECTION_IDS)('shows the real capture of the %s section', async (id) => {
    const page = await renderAstro(IndexPage);

    const sources = imageSourcesOf(sectionOf(page, id));
    for (const capture of CAPTURE_OF_SECTION[id]) {
      expect(sources.some((source) => source.includes(`/screens/${capture}.`))).toBe(true);
    }
  });

  it('gives every image an alt text and fixed dimensions', async () => {
    const page = await renderAstro(IndexPage);

    const images = [...page.querySelectorAll('img')];
    const loose = images.filter(
      (img) => !img.alt || !img.getAttribute('width') || !img.getAttribute('height'),
    );
    expect(images.length).toBeGreaterThan(0);
    expect(loose.map((img) => img.outerHTML)).toEqual([]);
  });

  it('names no Kael in any alt text, only the mascot Kaoru', async () => {
    const page = await renderAstro(IndexPage);

    const alts = [...page.querySelectorAll('img')].map((img) => img.alt);
    expect(alts.filter((alt) => /kael/i.test(alt))).toEqual([]);
    expect(alts.some((alt) => alt.includes('Kaoru'))).toBe(true);
  });

  it('runs the staged round in the combat section, with Kaoru and the ogre on turn', async () => {
    const page = await renderAstro(IndexPage);

    const tracker = sectionOf(page, 'combate').querySelector('[data-encounter-tracker]');
    expect(tracker?.textContent).toContain('Kaoru');
    expect(tracker?.querySelector('[data-encounter-turn]')?.textContent?.trim()).toBe(
      'Ogro das Cinzas',
    );
  });

  it('puts the d20 stage in the dice and chat section', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.querySelector('[data-dice-stage]')?.closest('section')?.id).toBe('dados');
  });

  it('shows every line of every section exactly once, each in its own list item', async () => {
    const page = await renderAstro(IndexPage);

    const items = lineTextsOf(page);
    const lines = landingCopy.sections.flatMap((section) => [
      ...section.lines,
      ...(section.diceLines ?? []),
      ...(section.chatLines ?? []),
    ]);
    const counts = lines.map((line) => items.filter((item) => item === line).length);
    expect(lines.length).toBeGreaterThan(0);
    expect(counts).toEqual(lines.map(() => 1));
  });

  it('puts each section title in an h2 with no numeral before it', async () => {
    const page = await renderAstro(IndexPage);

    const titles = FEATURE_SECTION_IDS.map(
      (id) => sectionOf(page, id).querySelector('h2')?.textContent?.trim() ?? '',
    );
    expect(titles).toEqual(landingCopy.sections.map((section) => section.title));
    expect(page.body.textContent).not.toMatch(/\bAto\s+[IVX]+\b/);
  });

  it('has no scroll reveal, no italic and no display face on the home', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.querySelectorAll('[data-reveal]')).toHaveLength(0);
    expect(page.querySelectorAll('em')).toHaveLength(0);
    expect(page.querySelectorAll('.font-display')).toHaveLength(0);
  });

  it('draws no feature icon: the only svg in a feature section is the tracker hit points bar', async () => {
    const page = await renderAstro(IndexPage);

    const icons = FEATURE_SECTION_IDS.flatMap((id) => [
      ...sectionOf(page, id).querySelectorAll('svg'),
    ]).filter((svg) => svg.closest('[data-encounter-tracker]') === null);
    expect(icons.map((svg) => svg.outerHTML)).toEqual([]);
  });

  it('starts the parallax, the d20, the staged round and the download buttons from its script', () => {
    for (const start of [
      'startHeroParallax(',
      'startDiceAct(',
      'startStagedRound(',
      'enhanceDownloadCtas(',
    ]) {
      expect(INDEX_SOURCE).toContain(start);
    }
  });

  it('closes the session with the download section', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.querySelector('#baixar h2')?.textContent?.trim()).toBe('Baixe e jogue');
  });

  it('offers creating an account next to the download', async () => {
    const page = await renderAstro(IndexPage);

    const download = page.getElementById('baixar');
    expect(download?.querySelector('a[data-download-cta]')).not.toBeNull();
    expect(
      download?.querySelector('a[href="https://mesa.lorkarium.test/sign-up"]')?.textContent,
    ).toContain('Criar conta');
  });

  it('asks for no invite anywhere on the landing', async () => {
    const page = await renderAstro(IndexPage);

    expect(page.body.textContent).not.toMatch(/convite/i);
  });
});
