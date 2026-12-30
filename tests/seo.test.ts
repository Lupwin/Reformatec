import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildSitemapXml,
  getIndexableSitemapRoutes,
  resolveRouteSeo,
  ROUTE_SEO_MAP,
  SITE_BASE_URL,
} from '../src/config/seoRoutes.ts';

test('Private routes enforce noindex, nofollow in resolveRouteSeo', () => {
  for (const privatePath of ['/admin', '/aprobar', '/portal']) {
    const meta = resolveRouteSeo(privatePath);
    assert.ok(meta, `Expected SEO metadata for ${privatePath}`);
    assert.equal(meta!.robots, 'noindex, nofollow');
  }
});

test('Core SEO routes consistently reflect Madrid, Alicante, Valencia, and Málaga', () => {
  for (const route of ['/', '/zonas', '/colaboradores']) {
    const meta = ROUTE_SEO_MAP[route];
    assert.ok(meta, `Missing ROUTE_SEO_MAP entry for ${route}`);
    const combined = `${meta.title} ${meta.description}`;
    for (const city of ['Madrid', 'Alicante', 'Valencia', 'Málaga']) {
      assert.ok(combined.includes(city), `Expected ${city} in SEO meta for ${route}`);
    }
  }
});

test('public/sitemap.xml matches indexable routes and excludes noindex routes', () => {
  const sitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
  const sitemapXml = fs.readFileSync(sitemapPath, 'utf-8');

  const indexable = getIndexableSitemapRoutes();
  assert.ok(indexable.includes('/'));
  assert.ok(indexable.includes('/reformas-malaga'));
  assert.ok(!indexable.includes('/estado'), '/estado is noindex and must not be in sitemap');

  for (const route of indexable) {
    const expectedLoc = `<loc>${SITE_BASE_URL}${route}</loc>`;
    assert.ok(sitemapXml.includes(expectedLoc), `Missing ${expectedLoc} in public/sitemap.xml`);
  }

  for (const excluded of ['/admin', '/aprobar', '/portal', '/estado']) {
    assert.ok(
      !sitemapXml.includes(`<loc>${SITE_BASE_URL}${excluded}</loc>`),
      `Excluded route ${excluded} leaked into public/sitemap.xml`,
    );
  }

  const generated = buildSitemapXml('2026-12-30');
  assert.equal(sitemapXml.trim(), generated.trim());
});
