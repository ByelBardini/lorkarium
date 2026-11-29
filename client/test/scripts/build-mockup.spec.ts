import { describe, expect, it } from 'vitest';
import {
  inlineBuiltAssets,
  mockupCssOf,
  mockupMainOf,
  mockupRoutesOf,
} from '../../scripts/build-mockup';

const SCREENS_DIR = 'C:/repo/docs/plans/2026-11-28-diario/telas';
const CLIENT_DIR = 'C:/repo/client';

describe('mockupRoutesOf', () => {
  it('two screens become two routes in alphabetical order, whatever the listing order', () => {
    const files = ['diario-vazio.mockup.tsx', 'diario-cheio.mockup.tsx'];

    expect(mockupRoutesOf(SCREENS_DIR, files)).toEqual(['diario-cheio', 'diario-vazio']);
  });

  it('a helper that does not end in .mockup.tsx stays importable but is not a route', () => {
    const files = ['apoio.tsx', 'diario-vazio.mockup.tsx', 'notas.md'];

    expect(mockupRoutesOf(SCREENS_DIR, files)).toEqual(['diario-vazio']);
  });

  it('a folder without any screen is refused, citing the folder and the expected name', () => {
    expect(() => mockupRoutesOf(SCREENS_DIR, ['apoio.tsx'])).toThrow(
      `${SCREENS_DIR}: esperado ao menos um <nome>.mockup.tsx`,
    );
  });

  it.each(['Diário', 'diario_vazio', 'diario--vazio', '-diario'])(
    'a screen named %s is refused with the name and the [a-z0-9-] shape of a #hash',
    (name) => {
      const files = [`${name}.mockup.tsx`];

      expect(() => mockupRoutesOf(SCREENS_DIR, files)).toThrow(
        `"${name}.mockup.tsx": esperado [a-z0-9-]`,
      );
    },
  );
});

describe('mockupMainOf', () => {
  const main = mockupMainOf(SCREENS_DIR, ['diario-cheio', 'diario-vazio']);

  it('imports each screen by its absolute path, as the default export', () => {
    expect(main).toContain(`import Screen0 from "${SCREENS_DIR}/diario-cheio.mockup.tsx";`);
    expect(main).toContain(`import Screen1 from "${SCREENS_DIR}/diario-vazio.mockup.tsx";`);
  });

  it('the index links every route by its #hash, in the routes order', () => {
    const cheio = main.indexOf('href="#diario-cheio"');
    const vazio = main.indexOf('href="#diario-vazio"');

    expect(cheio).toBeGreaterThan(-1);
    expect(vazio).toBeGreaterThan(cheio);
  });

  it('routes by location.hash, following hashchange', () => {
    expect(main).toContain('"diario-cheio": Screen0');
    expect(main).toContain("'hashchange'");
    expect(main).toContain('location.hash');
  });

  it('a helper is never imported by the entry: only the screens are', () => {
    expect(main).not.toContain('apoio');
  });
});

describe('mockupCssOf', () => {
  const css = mockupCssOf(CLIENT_DIR, SCREENS_DIR);

  it('imports the app stylesheet: the real tokens, fonts and Tailwind', () => {
    expect(css).toContain(`@import "${CLIENT_DIR}/src/index.css";`);
  });

  // docs/plans is gitignored and outside client/: Tailwind v4 skips it unless told.
  it('declares the screens folder and client/src as @source', () => {
    expect(css).toContain(`@source "${SCREENS_DIR}";`);
    expect(css).toContain(`@source "${CLIENT_DIR}/src";`);
  });
});

describe('inlineBuiltAssets', () => {
  const HTML = [
    '<head>',
    '<script type="module" crossorigin src="./assets/index-3f2a.js"></script>',
    '<link rel="stylesheet" crossorigin href="./assets/index-9c8d.css">',
    '</head>',
  ].join('\n');
  const ASSETS: Readonly<Record<string, string>> = {
    'assets/index-3f2a.js': 'const tag = "</script>"; const cost = "$&";',
    'assets/index-9c8d.css': 'body{color:red}',
  };
  const inlined = inlineBuiltAssets(HTML, (file) => ASSETS[file] ?? '');

  it('the script and the stylesheet go inside the html: it opens from file://', () => {
    expect(inlined).toContain('<style>body{color:red}</style>');
    expect(inlined).not.toContain('src="./assets');
    expect(inlined).not.toContain('href="./assets');
  });

  it('a </script> inside the bundle is escaped and $ patterns are kept verbatim', () => {
    expect(inlined).toContain(
      '<script type="module">const tag = "<\\/script>"; const cost = "$&";</script>',
    );
  });
});
