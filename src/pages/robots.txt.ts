import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
  const customDomain = Boolean(site && !site.hostname.endsWith('.github.io'));
  const indexingEnabled = import.meta.env.PUBLIC_INDEXING_ENABLED === 'true' && customDomain;
  const sitemap = indexingEnabled && site ? '\nSitemap: ' + new URL(base + 'sitemap.xml', site).href + '\n' : '';
  return new Response('User-agent: *\nAllow: /\n' + sitemap, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
