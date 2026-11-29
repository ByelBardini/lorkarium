import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import type { InlineConfig, Plugin } from 'vite';

export type MockupBuildPaths = Readonly<{
  /** The `client/` folder: the alias `@`, and where packages resolve from. */
  clientDir: string;
  /** The generated `index.html`, `main.tsx` and `mockup.css`: the Vite root. */
  entryDir: string;
  outDir: string;
}>;

const NOT_A_PACKAGE = /^(\.{1,2}\/|\/|[a-zA-Z]:[\\/]|@\/|\0|virtual:)/;

/** Whether a package imported by a file outside `client/` (a screen in `docs/plans/`, or the
 *  generated entry) must resolve from `client/`: pnpm hoists nothing to the repository root, so
 *  `react` or `lucide-react` are found only under `client/node_modules`.
 *
 *  Example: `redirectsToClient('lucide-react', 'C:/repo/docs/plans/x/telas/a.mockup.tsx', 'C:/repo/client') // true` */
export function redirectsToClient(
  id: string,
  importer: string | undefined,
  clientDir: string,
): boolean {
  if (importer === undefined || NOT_A_PACKAGE.test(id)) return false;
  const from = importer.split(path.sep).join('/');
  if (from.includes('/node_modules/')) return false;
  return !from.startsWith(`${clientDir.split(path.sep).join('/')}/`);
}

function resolveFromClient(clientDir: string): Plugin {
  const clientImporter = path.join(clientDir, 'index.html');
  return {
    name: 'lorkarium-mockup-resolve-from-client',
    enforce: 'pre',
    resolveId(id, importer, options) {
      if (!redirectsToClient(id, importer, clientDir)) return null;
      return this.resolve(id, clientImporter, { ...options, skipSelf: true });
    },
  };
}

/** The Vite config of `scripts/build-mockup.ts`: the app's alias, React and Tailwind, relative
 *  paths and one chunk with every asset (the fonts included) inlined, so the page opens alone.
 *
 *  Example: `await build(mockupViteConfigOf({ clientDir, entryDir, outDir }))` */
export function mockupViteConfigOf(paths: MockupBuildPaths): InlineConfig {
  return {
    configFile: false,
    root: paths.entryDir,
    base: './',
    publicDir: false,
    logLevel: 'warn',
    plugins: [resolveFromClient(paths.clientDir), react(), tailwindcss()],
    resolve: {
      alias: { '@': path.join(paths.clientDir, 'src') },
      dedupe: ['react', 'react-dom'],
    },
    build: {
      outDir: paths.outDir,
      emptyOutDir: true,
      assetsInlineLimit: () => true,
      // One file on purpose: the size warning only repeats it.
      chunkSizeWarningLimit: Number.POSITIVE_INFINITY,
      rolldownOptions: { output: { codeSplitting: false } },
    },
  };
}
