import { getCollection } from 'astro:content';
import { describe, expect, it } from 'vitest';
import SiteHeader from '@/components/site-header.astro';
import { guideNavLinksOf } from '@/lib/guides';
import { renderAstro } from '../support/render-astro';

function linkNamed(page: Document, name: string): HTMLAnchorElement | undefined {
  const links = Array.from(page.querySelectorAll('a'));
  return links.find((link) => link.textContent?.trim() === name);
}

describe('the site header', () => {
  it('sends "Já tenho conta" to the login of the web app', async () => {
    const page = await renderAstro(SiteHeader);

    expect(linkNamed(page, 'Já tenho conta')?.href).toBe('https://mesa.lorkarium.test/login');
  });

  it('sends "Criar conta" to the public sign-up of the web app', async () => {
    const page = await renderAstro(SiteHeader);

    expect(linkNamed(page, 'Criar conta')?.href).toBe('https://mesa.lorkarium.test/sign-up');
  });

  it('puts "Criar conta" between the login link and "Baixar"', async () => {
    const page = await renderAstro(SiteHeader);

    const order = Array.from(page.querySelectorAll('a')).map((link) => link.textContent?.trim());
    const login = order.indexOf('Já tenho conta');
    expect(order.indexOf('Criar conta')).toBe(login + 1);
    expect(order.indexOf('Baixar')).toBe(login + 2);
  });

  it('sends "Baixar" to the thank-you page as a download CTA', async () => {
    const page = await renderAstro(SiteHeader);

    const download = linkNamed(page, 'Baixar');
    expect(download?.getAttribute('href')).toBe('/obrigado/');
    expect(download?.hasAttribute('data-download-cta')).toBe(true);
  });

  it.each([
    ['O mapa', '/#mapa'],
    ['Combate', '/#combate'],
    ['Perguntas', '/#perguntas'],
    ['Planos', '/planos/'],
  ])('links "%s" to %s', async (name, href) => {
    const page = await renderAstro(SiteHeader);

    expect(linkNamed(page, name)?.getAttribute('href')).toBe(href);
  });

  it('lists the sections of the home in page order, then the plans and the guides', async () => {
    const page = await renderAstro(SiteHeader);

    const labels = Array.from(page.querySelectorAll('nav a')).map((link) =>
      link.textContent?.trim(),
    );
    expect(labels).toEqual(['O mapa', 'Combate', 'Perguntas', 'Planos', 'Recursos']);
  });

  it('leaves #preparar out of the header, so five links fit in one line at 1024 px', async () => {
    const page = await renderAstro(SiteHeader);

    expect(page.querySelectorAll('header a[href$="#preparar"]')).toHaveLength(0);
  });

  it('links nowhere to the old #cena act', async () => {
    const page = await renderAstro(SiteHeader);

    expect(page.querySelectorAll('a[href*="#cena"]')).toHaveLength(0);
  });

  it('links the hub of recursos while it has a visible guide', async () => {
    const page = await renderAstro(SiteHeader);

    const hubs = guideNavLinksOf(await getCollection('guides'), true);
    expect(hubs).toEqual([{ label: 'Recursos', href: '/recursos/' }]);
    for (const hub of hubs) expect(linkNamed(page, hub.label)?.getAttribute('href')).toBe(hub.href);
  });

  it('takes the brand back to the top of the landing', async () => {
    const page = await renderAstro(SiteHeader);

    const brand = page.querySelector('a[href="/#topo"]');
    expect(brand?.textContent).toContain('LORKARIUM');
  });

  it('hides the anchors, the login and the sign-up on phones, keeping brand and "Baixar"', async () => {
    const page = await renderAstro(SiteHeader);

    expect(page.querySelector('nav')?.classList.contains('hidden')).toBe(true);
    expect(linkNamed(page, 'Já tenho conta')?.classList.contains('hidden')).toBe(true);
    expect(linkNamed(page, 'Criar conta')?.classList.contains('hidden')).toBe(true);
    expect(linkNamed(page, 'Baixar')?.classList.contains('hidden')).toBe(false);
  });

  it('shows the anchors and the login only from 1280 px, where they fit in one line', async () => {
    const page = await renderAstro(SiteHeader);

    const nav = page.querySelector('nav')?.classList;
    expect(nav?.contains('xl:flex')).toBe(true);
    expect(nav?.contains('md:flex')).toBe(false);
    expect(linkNamed(page, 'Já tenho conta')?.classList.contains('xl:inline')).toBe(true);
    expect(linkNamed(page, 'Já tenho conta')?.classList.contains('sm:inline')).toBe(false);
  });
});
