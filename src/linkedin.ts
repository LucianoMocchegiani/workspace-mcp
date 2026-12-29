import { activePage, openBrowserPage } from './browser.js';
import { config } from './config.js';

/** Copia el permalink del post desde el menú de controles (no está en el DOM). */
async function copyPostLink(page: any, mid: string): Promise<string> {
  const before = await page.evaluate(() => ((globalThis as any).__mcpCopied ?? []).length);
  const menu = page.locator(`[data-mcp-post="${mid}"] button[aria-label*="menú de controles"], [data-mcp-post="${mid}"] button[aria-label*="control menu"]`).first();
  await menu.click({ timeout: 3_000 }).catch(() => {});
  await page.waitForTimeout(500);
  await page.getByText(/copiar enlace a la publicaci|copy link to post/i).first().click({ timeout: 3_000 }).catch(() => {});
  await page.waitForTimeout(400);
  const got: string[] = await page.evaluate((n: number) => ((globalThis as any).__mcpCopied ?? []).slice(n), before);
  await page.keyboard.press('Escape').catch(() => {});
  return got[0] ?? '';
}

/**
 * Lee una publicación individual (postUrl) y devuelve JSON con el texto
 * completo y los emails del post (el feed los corta a 280 chars).
 */
export async function linkedinPost(url: string): Promise<string> {
  if (!/(^|\.)linkedin\.com$/.test(new URL(url).hostname)) {
    throw new Error('Solo se aceptan URLs de linkedin.com');
  }
  if (!config.browserStorageState) {
    throw new Error('Falta WORKSPACE_MCP_BROWSER_STORAGE_STATE (exportá la sesión de LinkedIn).');
  }
  await openBrowserPage(url);
  const page = await activePage();
  await page.waitForSelector('[data-testid="expandable-text-box"]', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(1_000);

  const data = await page.evaluate(() => {
    const d = (globalThis as any).document;
    const box = d.querySelector('[data-testid="expandable-text-box"]');
    const text = box ? ((box.innerText ?? '') as string).trim() : '';
    return {
      text,
      emails: [...new Set((text.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? []))],
    };
  });

  return JSON.stringify({ url, ...data });
}

/**
 * Lee el feed de LinkedIn con la sesión guardada, scrolleando hasta juntar
 * `limit` posts distintos, y devuelve JSON compacto (author, headline, time,
 * text ≤280, emails, url del perfil, postUrl del post).
 */
export async function linkedinFeed(limit = 20): Promise<string> {
  if (!config.browserStorageState) {
    throw new Error('Falta WORKSPACE_MCP_BROWSER_STORAGE_STATE (exportá la sesión de LinkedIn).');
  }
  await openBrowserPage('https://www.linkedin.com/feed/');
  const page = await activePage();
  await page.waitForSelector('[data-testid="mainFeed"]', { timeout: 15_000 }).catch(() => {});
  await page.waitForTimeout(3_000);

  // LinkedIn copia el permalink con navigator.clipboard.writeText: lo interceptamos.
  await page.evaluate(() => {
    const g = globalThis as any;
    if (g.__mcpCopied) return;
    g.__mcpCopied = [];
    const cb = g.navigator?.clipboard;
    if (!cb?.writeText) return;
    const orig = cb.writeText.bind(cb);
    cb.writeText = (t: string) => { g.__mcpCopied.push(t); return orig(t).catch(() => {}); };
  });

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
        const body = lines.slice(timeIdx >= 0 ? timeIdx + 2 : 1).join(' ');
        const mid = 'p' + out.length + '-' + Math.random().toString(36).slice(2, 7);
        el.setAttribute('data-mcp-post', mid);
        out.push({
          mid,
          author,
          headline: timeIdx > 0 ? lines[timeIdx - 1] : '',
          time: timeIdx >= 0 ? lines[timeIdx] : '',
          text: body.slice(0, 280),
          emails: [...new Set(((el.innerText ?? '') as string).match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [])],
          url,
        });
        if (out.length >= max) break;
      }
      return out;
    }, limit);

    for (const p of batch) {
      const key = p.url || `${p.author}|${p.text.slice(0, 80)}`;
      if (seen.has(key)) continue;
      p.postUrl = await copyPostLink(page, p.mid) || await copyPostLink(page, p.mid);
      seen.set(key, p);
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

  const items = [...seen.values()].slice(0, limit);
  // lnkd.in/p/xxx → URL larga del post (301)
  await Promise.all(items.map(async (p) => {
    if (p.postUrl && p.postUrl.includes('lnkd.in')) {
      try {
        const r = await fetch(p.postUrl, { redirect: 'manual' });
        const loc = r.headers.get('location');
        if (loc && loc.includes('linkedin.com')) p.postUrl = loc;
      } catch { /* deja el link corto */ }
    }
    delete p.mid;
  }));

  return JSON.stringify(items);
}
