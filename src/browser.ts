import { chromium, type Browser, type BrowserContext, type Locator, type Page } from 'playwright';
import { mkdirSync, existsSync } from 'node:fs';
import { config } from './config.js';
import { isBrowserUrlAllowed } from './browser-security.js';

// Persistencia de sesión: por defecto en /workspace (volumen montado en la VPS), fallback al cwd.
const STATE_FILE = process.env.WORKSPACE_MCP_BROWSER_STATE_FILE || (existsSync('/workspace') ? '/workspace/.storage-state.json' : '.storage-state.json');

async function saveState(current: BrowserContext): Promise<void> {
  try {
    mkdirSync(process.cwd(), { recursive: true });
    await current.storageState({ path: STATE_FILE });
  } catch { /* si falla el save, la sesión sigue viva en memoria */ }
}

let browser: Browser | undefined;
let context: BrowserContext | undefined;
let page: Page | undefined;
const errors: string[] = [];

function assertAllowed(raw: string): void {
  if (!isBrowserUrlAllowed(raw, config.browserAllowedOrigins)) {
    throw new Error(`URL no permitida. Orígenes autorizados: ${config.browserAllowedOrigins.join(', ')}`);
  }
}

async function getPage(): Promise<Page> {
  if (!page || page.isClosed()) throw new Error('No hay página abierta; usá browser_open primero.');
  return page;
}

/** Página actual, para helpers internos que scrapean (ej. linkedin.ts). */
export async function activePage(): Promise<Page> {
  return getPage();
}

export async function openBrowserPage(raw: string): Promise<string> {
  assertAllowed(raw);
  if (!browser)
    // --disable-dev-shm-usage: evita "Page crashed" del renderer en contenedores con /dev/shm chico (páginas pesadas como LinkedIn).
    browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  if (!context) {
    const persisted = existsSync(STATE_FILE) ? STATE_FILE : config.browserStorageState;
    context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      ...(persisted ? { storageState: persisted } : {}),
    });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await context.route('**/*', (route) => {
      if (isBrowserUrlAllowed(route.request().url(), config.browserAllowedOrigins)) return route.continue();
      return route.abort('blockedbyclient');
    });
    context.routeWebSocket('**/*', (route) => {
      if (isBrowserUrlAllowed(route.url(), config.browserAllowedOrigins)) return route.connectToServer();
      return route.close();
    });
  }
  // Reuso una sola página: cada newPage deja un renderer vivo en memoria (el leak que llevó al OOM).
  if (page && !page.isClosed()) await page.close();
  page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const response = await page.goto(raw, { waitUntil: 'domcontentloaded', timeout: 20_000 });
  // Guardo cookies/storage después de navegar: si el usuario loguea, la sesión queda en disco.
  await saveState(context);
  return `Abierta ${page.url()}${response ? ` (HTTP ${response.status()})` : ''}`;
}

export async function screenshot(): Promise<string> {
  const current = await getPage();
  return (await current.screenshot({ type: 'png' })).toString('base64');
}

export async function keyDown(key: string): Promise<string> {
  await (await getPage()).keyboard.down(key);
  return `Tecla presionada: ${key}`;
}

export async function keyUp(key: string): Promise<string> {
  await (await getPage()).keyboard.up(key);
  return `Tecla liberada: ${key}`;
}

export async function pressKeyFor(keyboard: { down(key: string): Promise<void>; up(key: string): Promise<void> }, key: string, durationMs: number): Promise<void> {
  await keyboard.down(key);
  try {
    await new Promise((resolve) => setTimeout(resolve, durationMs));
  } finally {
    await keyboard.up(key);
  }
}

export async function tapKey(key: string, durationMs: number): Promise<string> {
  await pressKeyFor((await getPage()).keyboard, key, durationMs);
  return `Tecla ${key} presionada ${durationMs} ms y liberada`;
}


export async function reloadBrowserPage(): Promise<string> {
  const current = await getPage();
  await current.reload({ waitUntil: 'domcontentloaded', timeout: 20_000 });
  return `Recargada ${current.url()}`;
}

export async function browserErrors(): Promise<string> {
  const result = errors.splice(0).slice(-50);
  return result.length ? result.join('\n') : 'Sin errores de consola registrados.';
}

export function parseTarget(raw: string): { text: string; last: boolean } {
  const trimmed = raw.trim();
  const prefix = trimmed.match(/^(first|last)\s+(.+)$/i);
  if (prefix) return { text: prefix[2], last: prefix[1].toLowerCase() === 'last' };
  const suffix = trimmed.match(/^(.+?)\s+(first|last)$/i);
  if (suffix) return { text: suffix[1], last: suffix[2].toLowerCase() === 'last' };
  return { text: trimmed, last: false };
}

async function pickVisible(locator: Locator, last: boolean): Promise<Locator | undefined> {
  const count = await locator.count().catch(() => 0);
  for (let i = 0; i < count; i++) {
    const item = locator.nth(last ? count - 1 - i : i);
    if ((await item.isVisible().catch(() => false)) && (await item.isEnabled().catch(() => false))) return item;
  }
  return undefined;
}

/** Prueba selector CSS → texto exacto → rol link/button → label/placeholder → texto parcial. */
async function resolveTarget(current: Page, raw: string): Promise<Locator> {
  const { text, last } = parseTarget(raw);
  const candidates = [
    () => current.locator(text),
    () => current.getByText(text, { exact: true }),
    () => current.getByRole('link', { name: text }),
    () => current.getByRole('button', { name: text }),
    () => current.getByLabel(text),
    () => current.getByPlaceholder(text),
    () => current.getByText(text),
  ];
  for (const make of candidates) {
    const found = await pickVisible(make(), last);
    if (found) return found;
  }
  throw new Error(`No encontré un elemento visible que coincida con "${raw}". Usá browser_axtree para ver la página.`);
}

export async function clickElement(raw: string): Promise<string> {
  const current = await getPage();
  await (await resolveTarget(current, raw)).click({ timeout: 10_000 });
  return `Click en "${raw}" → ${current.url()}`;
}

export async function typeInto(raw: string, text: string, submit: boolean): Promise<string> {
  const current = await getPage();
  const target = await resolveTarget(current, raw);
  await target.fill(text, { timeout: 10_000 });
  if (submit) await target.press('Enter');
  return `Texto escrito en "${raw}"${submit ? ' y Enter enviado' : ''}`;
}

export async function extractPage(selector: string, kind: 'text' | 'links' | 'tables'): Promise<string> {
  const current = await getPage();
  const root = selector ? current.locator(selector).first() : current.locator('body');
  if (kind === 'links') {
    const links = await root
      .locator('a[href]')
      .evaluateAll((els) => els.map((el) => `${(el.textContent ?? '').trim().slice(0, 80)} → ${(el as { href: string }).href}`));
    return links.slice(0, 100).join('\n') || 'Sin links.';
  }
  if (kind === 'tables') {
    const tables = await root.locator('table').evaluateAll((els) =>
      els.map((el) =>
        [...el.querySelectorAll('tr')]
          .map((tr) => [...tr.querySelectorAll('th,td')].map((c) => (c.textContent ?? '').trim()).join(' | '))
          .join('\n'),
      ),
    );
    return tables.join('\n\n').slice(0, 8000) || 'Sin tablas.';
  }
  const text = (await root.innerText({ timeout: 10_000 })).trim();
  return text.slice(0, 8000) || 'Sin texto.';
}

export async function ariaSnapshot(): Promise<string> {
  const current = await getPage();
  // shortcut: el snapshot puede ser enorme; se corta a 20k chars.
  return (await current.locator('body').ariaSnapshot()).slice(0, 20_000);
}

export async function closeBrowser(): Promise<string> {
  await browser?.close();
  browser = undefined;
  context = undefined;
  page = undefined;
  errors.length = 0;
  return 'Navegador cerrado.';
}
