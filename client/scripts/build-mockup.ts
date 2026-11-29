import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';
import { mockupViteConfigOf } from '../vite.mockup.config';

const SCREEN_SUFFIX = '.mockup.tsx';
// The route is a bare `#hash`: lowercase words joined by single hyphens.
const ROUTE_SHAPE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** The routes of a screens folder: one per `<name>.mockup.tsx`, alphabetical. Any other file
 *  (`apoio.tsx`) is only there for the screens to import.
 *
 *  Example: `mockupRoutesOf('telas', ['b.mockup.tsx', 'apoio.tsx', 'a.mockup.tsx']) // ['a', 'b']` */
export function mockupRoutesOf(dir: string, files: readonly string[]): readonly string[] {
  const screens = files.filter((file) => file.endsWith(SCREEN_SUFFIX));
  if (screens.length === 0) {
    throw new Error(`${dir}: esperado ao menos um <nome>${SCREEN_SUFFIX}; achados: [${files}]`);
  }
  return screens.map(routeOfScreen).sort();
}

function routeOfScreen(file: string): string {
  const route = file.slice(0, -SCREEN_SUFFIX.length);
  if (ROUTE_SHAPE.test(route)) return route;
  throw new Error(
    `"${file}": esperado [a-z0-9-] separado por um hífen (ex.: diario-vazio${SCREEN_SUFFIX}), pois a rota é o #hash`,
  );
}

/** The `main.tsx` of the build: imports each screen's default export, renders the one named by
 *  `location.hash` and, with no hash (or an unknown one), an index linking every route.
 *
 *  Example: `mockupMainOf('C:/repo/docs/plans/x/telas', ['diario-vazio'])` */
export function mockupMainOf(dir: string, routes: readonly string[]): string {
  const imports = routes.map(
    (route, at) => `import Screen${at} from ${JSON.stringify(`${dir}/${route}${SCREEN_SUFFIX}`)};`,
  );
  const table = routes.map((route, at) => `  ${JSON.stringify(route)}: Screen${at},`);
  const links = routes.map(
    (route) =>
      `        <li><a className="text-primary underline" href="#${route}">${route}</a></li>`,
  );
  return [...mainHead(imports, table), ...mainIndex(links), MAIN_TAIL].join('\n');
}

function mainHead(imports: readonly string[], table: readonly string[]): readonly string[] {
  return [MAIN_HEAD, ...imports, '', 'const SCREENS: Record<string, ComponentType> = {', ...table];
}

function mainIndex(links: readonly string[]): readonly string[] {
  return [
    '};',
    '',
    'function MockupIndex() {',
    '  return (',
    '    <main className="mx-auto max-w-xl p-8">',
    '      <h1 className="font-display text-3xl">Telas</h1>',
    '      <ul className="mt-4 space-y-2">',
    ...links,
    '      </ul>',
    '    </main>',
    '  );',
    '}',
  ];
}

const MAIN_HEAD = `import { StrictMode, useSyncExternalStore, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { TooltipProvider } from '@/components/ui/tooltip';
import './mockup.css';
`;

const MAIN_TAIL = `
function onHashChange(notify: () => void): () => void {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
}

function MockupApp() {
  const route = useSyncExternalStore(onHashChange, () => location.hash.slice(1));
  const Screen = SCREENS[route];
  return Screen ? <Screen /> : <MockupIndex />;
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <TooltipProvider>
      <MockupApp />
    </TooltipProvider>
  </StrictMode>,
);
`;

/** The entry stylesheet: the app's own `index.css` (tokens, fonts, Tailwind) plus `@source` on the
 *  screens folder, which Tailwind v4 skips for being outside `client/` and gitignored.
 *
 *  Example: `mockupCssOf('C:/repo/client', 'C:/repo/docs/plans/x/telas')` */
export function mockupCssOf(clientDir: string, screensDir: string): string {
  return [
    `@import "${clientDir}/src/index.css";`,
    `@source "${screensDir}";`,
    `@source "${clientDir}/src";`,
    '@source "./main.tsx";',
    '',
  ].join('\n');
}

const MOCKUP_HTML = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Telas</title>
  </head>
  <body class="bg-background text-foreground font-sans antialiased">
    <div id="root"></div>
    <script type="module" src="./main.tsx"></script>
  </body>
</html>
`;

const BUILT_SCRIPT = /<script type="module" crossorigin src="\.\/([^"]+)"><\/script>/g;
const BUILT_STYLESHEET = /<link rel="stylesheet" crossorigin href="\.\/([^"]+)">/g;

/** Moves the built script and stylesheet inside the html: a module script loaded from a file is
 *  blocked under `file://`, an inline one is not.
 *
 *  Example: `inlineBuiltAssets(html, (file) => readFileSync(path.join(outDir, file), 'utf8'))` */
export function inlineBuiltAssets(html: string, assetText: (file: string) => string): string {
  return html
    .replace(BUILT_SCRIPT, (_, file: string) => {
      const code = assetText(file).replaceAll('</script', '<\\/script');
      return `<script type="module">${code}</script>`;
    })
    .replace(BUILT_STYLESHEET, (_, file: string) => {
      return `<style>${assetText(file).replaceAll('</style', '<\\/style')}</style>`;
    });
}

const CLIENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function slashed(file: string): string {
  return file.split(path.sep).join('/');
}

async function writeMockupEntry(screensDir: string): Promise<string> {
  const routes = mockupRoutesOf(screensDir, await readdir(screensDir));
  const entryDir = await mkdtemp(path.join(tmpdir(), 'lorkarium-mockup-entry-'));
  await writeFile(path.join(entryDir, 'index.html'), MOCKUP_HTML);
  await writeFile(path.join(entryDir, 'main.tsx'), mockupMainOf(slashed(screensDir), routes));
  const css = mockupCssOf(slashed(CLIENT_DIR), slashed(screensDir));
  await writeFile(path.join(entryDir, 'mockup.css'), css);
  return entryDir;
}

async function inlineBuild(outDir: string): Promise<void> {
  const htmlFile = path.join(outDir, 'index.html');
  const built = await readFile(htmlFile, 'utf8');
  const assets = new Map<string, string>();
  for (const [, file] of built.matchAll(/(?:src|href)="\.\/([^"]+)"/g)) {
    if (file !== undefined) assets.set(file, await readFile(path.join(outDir, file), 'utf8'));
  }
  await writeFile(
    htmlFile,
    inlineBuiltAssets(built, (file) => assets.get(file) ?? ''),
  );
  await rm(path.join(outDir, 'assets'), { recursive: true, force: true });
}

/** Builds the screens of `screensDir` into `outDir`: one `index.html` that opens alone.
 *
 *  Example: `await buildMockup('docs/plans/x/telas', '/tmp/lorkarium-mockup/x')` */
export async function buildMockup(screensDir: string, outDir: string): Promise<void> {
  const entryDir = await writeMockupEntry(path.resolve(screensDir));
  try {
    await build(mockupViteConfigOf({ clientDir: CLIENT_DIR, entryDir, outDir }));
    await inlineBuild(outDir);
  } finally {
    await rm(entryDir, { recursive: true, force: true });
  }
}

// `pnpm --filter @lorkarium/client mockup <telas> [saída]`: paths relative to where pnpm ran.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [screensArg, outArg] = process.argv.slice(2);
  if (screensArg === undefined) throw new Error('uso: mockup <pasta das telas> [pasta de saída]');
  const cwd = process.env['INIT_CWD'] ?? process.cwd();
  const screensDir = path.resolve(cwd, screensArg);
  const outDir = outArg
    ? path.resolve(cwd, outArg)
    : path.join(tmpdir(), 'lorkarium-mockup', path.basename(path.dirname(screensDir)));
  await buildMockup(screensDir, outDir);
  process.stdout.write(`${path.join(outDir, 'index.html')}\n`);
}
