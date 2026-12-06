import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SITE_SRC = fileURLToPath(new URL('../../src', import.meta.url));
const ALLOWED_WEIGHTS: ReadonlySet<number> = new Set([400, 500, 600, 700]);

const TAILWIND_WEIGHTS: Readonly<Record<string, number>> = {
  thin: 100,
  extralight: 200,
  light: 300,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};
const CSS_KEYWORD_WEIGHTS: Readonly<Record<string, number>> = { normal: 400, bold: 700 };

const TAILWIND_WEIGHT_CLASS =
  /(?<![\w-])font-(thin|extralight|light|normal|medium|semibold|bold|extrabold|black|\[\d+\])(?![\w-])/g;
const CSS_FONT_WEIGHT = /font-weight\s*[:=]\s*["']?(\w+)/g;

type SourceText = { path: string; text: string };

function weightsOnLine(line: string): number[] {
  const fromClasses = [...line.matchAll(TAILWIND_WEIGHT_CLASS)].map(([, name = '']) =>
    name.startsWith('[') ? Number(name.slice(1, -1)) : (TAILWIND_WEIGHTS[name] ?? Number.NaN),
  );
  const fromCss = [...line.matchAll(CSS_FONT_WEIGHT)].map(
    ([, value = '']) => CSS_KEYWORD_WEIGHTS[value] ?? Number(value),
  );
  return [...fromClasses, ...fromCss];
}

function weightsOutsideTheFour(files: readonly SourceText[]): string[] {
  return files.flatMap(({ path, text }) =>
    text.split('\n').flatMap((line, index) =>
      weightsOnLine(line)
        .filter((weight) => !ALLOWED_WEIGHTS.has(weight))
        .map(
          (weight) => `${path}:${index + 1} uses weight ${weight}, expected 400, 500, 600 or 700`,
        ),
    ),
  );
}

function siteSourceFiles(): SourceText[] {
  return readdirSync(SITE_SRC, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.(css|astro|ts)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path: relative(SITE_SRC, path), text: readFileSync(path, 'utf8') }));
}

describe('font weights', () => {
  it('accepts the four weights as classes, CSS and SVG attributes', () => {
    const files = [
      { path: 'a.astro', text: '<b class="md:font-semibold font-bold">x</b>' },
      { path: 'b.css', text: 'h1 { font-weight: 500; }\np { font-weight: normal; }' },
      { path: 'c.astro', text: '<text font-weight="600">x</text>' },
    ];

    expect(weightsOutsideTheFour(files)).toEqual([]);
  });

  it('names the file, the line and the weight of an extrabold class', () => {
    const files = [{ path: 'cta.astro', text: 'const a = 1;\nclass="font-extrabold"' }];

    expect(weightsOutsideTheFour(files)).toEqual([
      'cta.astro:2 uses weight 800, expected 400, 500, 600 or 700',
    ]);
  });

  it('refuses an arbitrary class, a CSS weight and an SVG weight outside the four', () => {
    const files = [
      { path: 'a.astro', text: '<b class="font-[300]">x</b>' },
      { path: 'b.css', text: 'h1 { font-weight: 900; }' },
      { path: 'c.astro', text: '<text font-weight="800">x</text>' },
    ];

    expect(weightsOutsideTheFour(files)).toEqual([
      'a.astro:1 uses weight 300, expected 400, 500, 600 or 700',
      'b.css:1 uses weight 900, expected 400, 500, 600 or 700',
      'c.astro:1 uses weight 800, expected 400, 500, 600 or 700',
    ]);
  });

  it('ignores the font family classes', () => {
    const files = [{ path: 'a.astro', text: 'class="font-wordmark font-sans font-display"' }];

    expect(weightsOutsideTheFour(files)).toEqual([]);
  });

  it('keeps every weight in site/src among 400, 500, 600 and 700', () => {
    expect(weightsOutsideTheFour(siteSourceFiles())).toEqual([]);
  });
});
