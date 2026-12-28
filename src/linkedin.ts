import { activePage, openBrowserPage } from './browser.js';
import { config } from './config.js';

/**
 * Lee el feed de LinkedIn con la sesión guardada y devuelve JSON compacto
 * (author, headline, text ≤280, url) para no inflar el contexto del modelo.
 */
export async function linkedinFeed(limit = 20): Promise<string> {
  if (!config.browserStorageState) {
    throw new Error('Falta WORKSPACE_MCP_BROWSER_STORAGE_STATE (exportá la sesión de LinkedIn).');
  }
  await openBrowserPage('https://www.linkedin.com/feed/');
  const page = await activePage();
  await page.waitForSelector('div[data-urn*="urn:li:activity"]', { timeout: 15_000 }).catch(() => {});
  // shortcut: selectores del DOM de LinkedIn, frágiles; si devuelve [] hay que actualizarlos.
  // Sin DOM lib en tsconfig y sin funciones nombradas acá adentro (esbuild keepNames mete __name()).
  const posts = await page.evaluate((max) => {
    const txt = (el: unknown, sel: string): string =>
      (((el as HTMLElement).querySelector(sel) as HTMLElement | null)?.innerText ?? '').trim();
    return [...document.querySelectorAll('div[data-urn*="urn:li:activity"]')].slice(0, max).map((el) => ({
      author: txt(el, '.update-components-actor__title'),
      headline: txt(el, '.update-components-actor__description'),
      text: txt(el, '.feed-shared-update-v2__description, .update-components-text').slice(0, 280),
      url:
        (el.querySelector('a[data-control-name="actor"]') as HTMLAnchorElement | null)?.href ??
        el.getAttribute('data-urn') ??
        '',
    }));
  }, limit);
  return JSON.stringify(posts);
}
