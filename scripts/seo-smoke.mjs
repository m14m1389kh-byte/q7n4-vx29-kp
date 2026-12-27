import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';

const dir = new URL('../dist/', import.meta.url).pathname;
const walk = async (path) => {
  const entries = await readdir(path, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const full = join(path, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  }));
  return nested.flat();
};
const files = await walk(dir);
const htmlFiles = files.filter((file) => file.endsWith('.html'));
assert.ok(htmlFiles.length > 0, 'No generated HTML pages found in dist/.');

for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  const page = relative(dir, file);
  const robots = html.match(/<meta\b[^>]*name=["']robots["'][^>]*content=["']([^"']+)["'][^>]*>/i)?.[1] ?? '';
  const title = html.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
  const description = html.match(/<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i)?.[1];
  const lang = html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1];
  assert.ok(title, page + ': missing title');
  assert.ok(description?.trim(), page + ': missing meta description');
  assert.ok(['fa', 'en'].includes(lang), page + ': invalid or missing html lang');
  assert.match(robots, /noindex/i, page + ': page must remain noindex until custom-domain launch');
  assert.doesNotMatch(html, /<link\b[^>]*rel=["']canonical["']/i, page + ': canonical must not expose the temporary host');
  assert.doesNotMatch(html, /property=["']og:url["']/i, page + ': Open Graph URL must not expose the temporary host');
  assert.doesNotMatch(html, /<link\\b[^>]*rel=[\"']alternate[\"'][^>]*hreflang=/i, page + ': alternate URLs must wait for the custom domain');
  assert.doesNotMatch(html, /application\/ld\+json/i, page + ': structured data must wait for the custom domain');
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
  assert.doesNotMatch(head, /(?:github\.io|m14m1389kh-byte)/i, page + ': GitHub host/owner leaked into head metadata');
  for (const img of html.matchAll(/<img\b[^>]*>/gi)) {
    assert.match(img[0], /\balt\s*=/i, page + ': image is missing alt attribute');
  }
}

assert.equal(files.some((file) => file.endsWith('/sitemap.xml')), false, 'Sitemap must remain unpublished until custom-domain indexing is enabled.');
const robots = await readFile(join(dir, 'robots.txt'), 'utf8');
assert.match(robots, /^User-agent:\s*\*/m, 'robots.txt is missing the wildcard user-agent');
assert.match(robots, /^Allow:\s*\//m, 'robots.txt must allow crawling so crawlers can see the noindex directive');
assert.doesNotMatch(robots, /^Sitemap:/m, 'No sitemap may be advertised before custom-domain launch');

console.log('SEO privacy smoke test passed: all HTML pages are noindex, canonical/OG/hreflang/JSON-LD are suppressed, no GitHub host appears in head metadata, and sitemap is unpublished.');
