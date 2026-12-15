import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { config } from './config.js';
import { isBrowserUrlAllowed } from './browser-security.js';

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

export async function openBrowserPage(raw: string): Promise<string> {
  assertAllowed(raw);
  if (!browser) browser = await chromium.launch({ headless: true });
  if (!context) {
    context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    await context.route('**/*', (route) => {
      if (isBrowserUrlAllowed(route.request().url(), config.browserAllowedOrigins)) return route.continue();
      return route.abort('blockedbyclient');
    });
    context.routeWebSocket('**/*', (route) => {
      if (isBrowserUrlAllowed(route.url(), config.browserAllowedOrigins)) return route.connectToServer();
      return route.close();
    });
  }
  page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  const response = await page.goto(raw, { waitUntil: 'domcontentloaded', timeout: 20_000 });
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

export async function closeBrowser(): Promise<string> {
  await browser?.close();
  browser = undefined;
  context = undefined;
  page = undefined;
  errors.length = 0;
  return 'Navegador cerrado.';
}
