import { activePage, openBrowserPage } from './browser.js';
import { config } from './config.js';

/**
 * Lee el feed de LinkedIn con la sesión guardada, scrolleando hasta juntar
 * `limit` posts distintos, y devuelve JSON compacto (author, headline, time,
 * text ≤280, url) para no inflar el contexto del modelo.
 */
export async function linkedinFeed(limit = 20): Promise<string> {
  if (!config.browserStorageState) {
    throw new Error('Falta WORKSPACE_MCP_BROWSER_STORAGE_STATE (exportá la sesión de LinkedIn).');
  }
  await openBrowserPage('https://www.linkedin.com/feed/');
  const page = await activePage();
  await page.waitForSelector('[data-testid="mainFeed"]', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(3_000);

  // shortcut: LinkedIn usa clases hasheadas y virtualiza el feed; parseamos el texto de
  // [data-testid=mainFeed] en vez de selectores de clase. Si devuelve [] hay que revisarlo.
  // Sin lib DOM (any) y sin funciones nombradas en evaluate: esbuild keepNames mete __name().
  const seen = new Map<string, any>();
  for (let i = 0; i < 15 && seen.size < limit; i++) {
    const batch = await page.evaluate((max) => {
      const d = (globalThis as any).document;
      const feed = d.querySelector('[data-testid="mainFeed"]');
      if (!feed) return [];
      const out: any[] = [];
      for (const el of [...feed.children]) {
        const lines = ((el.innerText ?? '') as string).split('\n').map((s: string) => s.trim()).filter(Boolean);
        if (lines[0] !== 'Publicación en el feed') continue;
        const badge = lines.findIndex((l: string, i2: number) => i2 > 0 && /^•\s*\d/.test(l));
        const author = badge > 0 ? lines[badge - 1] : '';
        const links = [...el.querySelectorAll('a[href*="/in/"]')].map((a: any) => ({
          h: a.getAttribute('href') as string,
          t: ((a.innerText ?? '') as string).trim(),
        }));
        const url = (links.find((l: any) => author && l.t.startsWith(author.split(' ')[0]))?.h ?? links[0]?.h ?? '') as string;
        const timeIdx = lines.findIndex((l: string) => /^\d+\s*(h|m|d|sem)\b/.test(l));
        out.push({
          author,
          headline: timeIdx > 0 ? lines[timeIdx - 1] : '',
          time: timeIdx >= 0 ? lines[timeIdx] : '',
          text: lines.slice(timeIdx >= 0 ? timeIdx + 2 : 1).join(' ').slice(0, 280),
          url,
        });
        if (out.length >= max) break;
      }
      return out;
    }, limit);

    for (const p of batch) {
      const key = p.url || `${p.author}|${p.text.slice(0, 80)}`;
      if (!seen.has(key)) seen.set(key, p);
    }
    if (seen.size >= limit) break;

    await page.evaluate(() => {
      const d = (globalThis as any).document;
      const feed = d.querySelector('[data-testid="mainFeed"]');
      let el = feed;
      while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
      if (el) el.scrollTop = el.scrollHeight;
      (globalThis as any).scrollTo(0, d.body.scrollHeight);
    });
    await page.waitForTimeout(2_500);
  }

  return JSON.stringify([...seen.values()].slice(0, limit));
}
