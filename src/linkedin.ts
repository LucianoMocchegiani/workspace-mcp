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
  // tsconfig no incluye lib DOM → any. Sin funciones nombradas (esbuild keepNames mete __name()).
  const posts = await page.evaluate((max) => {
    const d = (globalThis as any).document;
    const txt = (el: any, sel: string): string =>
      ((el.querySelector(sel)?.innerText ?? '') as string).trim();
    return [...d.querySelectorAll('div[data-urn*="urn:li:activity"]')].slice(0, max).map((el: any) => ({
      author: txt(el, '.update-components-actor__title'),
      headline: txt(el, '.update-components-actor__description'),
      text: txt(el, '.feed-shared-update-v2__description, .update-components-text').slice(0, 280),
      url: (el.querySelector('a[data-control-name="actor"]')?.href ?? el.getAttribute('data-urn') ?? '') as string,
    }));
  }, limit);
  return JSON.stringify(posts);
}
