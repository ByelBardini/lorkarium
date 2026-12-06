import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The scroll reveal left the landing on 2026-12-03: blocks fading in on scroll read as a template.
const SITE_SRC = fileURLToPath(new URL('../../src', import.meta.url));
const GLOBAL_CSS = join(SITE_SRC, 'styles', 'global.css');

interface SourceFile {
  path: string;
  text: string;
}

function revealRulesOf(css: string): string[] {
  return css
    .split('\n')
    .map((line, index) => ({ line: line.trim(), number: index + 1 }))
    .filter(({ line }) => line.includes('[data-reveal'))
    .map(({ line, number }) => `global.css:${number} still styles [data-reveal]: ${line}`);
}

function revealScriptUsesOf(files: SourceFile[]): string[] {
  return files
    .filter(({ text }) => /reveal-on-scroll|startRevealOnScroll/.test(text))
    .map(({ path }) => `${path} still imports or starts the scroll reveal`);
}

function siteSourcesOf(dir: string): SourceFile[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((entry) => entry.isFile() && /\.(astro|ts)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
    .map((path) => ({ path, text: readFileSync(path, 'utf8') }));
}

describe('no scroll reveal on the landing', () => {
  it('names the line of a reveal rule in a sample stylesheet', () => {
    const css = 'a { color: red; }\nhtml[data-motion] [data-reveal] {\n  opacity: 0;\n}';

    expect(revealRulesOf(css)).toEqual([
      'global.css:2 still styles [data-reveal]: html[data-motion] [data-reveal] {',
    ]);
  });

  it('names the file that still imports the reveal script', () => {
    const files = [
      { path: 'a.astro', text: "import { startHeroParallax } from '@/scripts/hero-parallax';" },
      {
        path: 'b.astro',
        text: "import { startRevealOnScroll } from '@/scripts/reveal-on-scroll';",
      },
    ];

    expect(revealScriptUsesOf(files)).toEqual([
      'b.astro still imports or starts the scroll reveal',
    ]);
  });

  it('keeps global.css free of [data-reveal] rules', () => {
    expect(revealRulesOf(readFileSync(GLOBAL_CSS, 'utf8'))).toEqual([]);
  });

  it('keeps every site source free of the reveal script', () => {
    expect(revealScriptUsesOf(siteSourcesOf(SITE_SRC))).toEqual([]);
  });
});
