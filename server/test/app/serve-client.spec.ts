import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serveClient } from '../../src/app/serve-client';

let distDir: string;
let app: FastifyInstance;

function fakeClientBuild(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'lorkarium-serve-client-'));
  writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Lorkarium</title>');
  mkdirSync(path.join(dir, 'assets'));
  writeFileSync(path.join(dir, 'assets', 'main-abc123.js'), 'console.log(1);');
  return dir;
}

beforeEach(async () => {
  distDir = fakeClientBuild();
  app = Fastify();
  await serveClient(app, distDir);
  await app.ready();
});

afterEach(async () => {
  await app.close();
  rmSync(distDir, { recursive: true, force: true });
});

describe('serveClient', () => {
  it('serves a hashed asset as immutable', async () => {
    const response = await app.inject({ method: 'GET', url: '/assets/main-abc123.js' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('answers a deep link with the index, revalidated on every load', async () => {
    const response = await app.inject({ method: 'GET', url: '/campaigns/x' });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toMatch(/text\/html/);
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  // Regression: in the rolling update a request for a new chunk reached the old container,
  // and the CDN kept that 404 (4 h in the browser) after the new one had the file.
  it('forbids any cache of a missing hashed asset', async () => {
    const response = await app.inject({ method: 'GET', url: '/assets/missing-xyz789.js' });

    expect(response.statusCode).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('forbids any cache of an unknown API route', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/nada' });

    expect(response.statusCode).toBe(404);
    expect(response.headers['cache-control']).toBe('no-store');
  });
});
