import { describe, expect, it } from 'vitest';
import { redirectsToClient } from '../vite.mockup.config';

const CLIENT_DIR = 'C:/repo/client';
const SCREEN = 'C:/repo/docs/plans/2026-11-28-diario/telas/diario-vazio.mockup.tsx';

describe('redirectsToClient', () => {
  it('a package imported by a screen outside client/ resolves from client/', () => {
    expect(redirectsToClient('lucide-react', SCREEN, CLIENT_DIR)).toBe(true);
  });

  it('a package imported from inside client/ keeps the normal resolution', () => {
    expect(redirectsToClient('react', `${CLIENT_DIR}/src/main.tsx`, CLIENT_DIR)).toBe(false);
  });

  it('a dependency importing its own dependency keeps the normal resolution', () => {
    const dep = 'C:/repo/node_modules/.pnpm/radix-ui@1.8.1/node_modules/radix-ui/dist/index.mjs';

    expect(redirectsToClient('@radix-ui/react-slot', dep, CLIENT_DIR)).toBe(false);
  });

  it.each(['./apoio', '../apoio', '/abs/file.tsx', 'C:/repo/file.tsx', '@/components/ui/button'])(
    '%s is not a package: no redirect',
    (id) => {
      expect(redirectsToClient(id, SCREEN, CLIENT_DIR)).toBe(false);
    },
  );

  it('the entry itself (no importer) keeps the normal resolution', () => {
    expect(redirectsToClient('react', undefined, CLIENT_DIR)).toBe(false);
  });
});
