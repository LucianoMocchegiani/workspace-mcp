import { spawn } from 'node:child_process';
import type { CDPSession, Page } from 'playwright';
import { chromium } from 'playwright';

/**
 * Navegador visible por HTTP: screencast por CDP (funciona headless, sin Xvfb)
 * + input reenviado. Un solo usuario a la vez; shortcut: polling en vez de
 * WebSocket (más simple, ~300ms de latencia), cambiar si hiciera falta stream fluido.
 */
let page: Page | null = null;
let cdp: CDPSession | null = null;
let latestFrame: string | null = null;

async function ensurePage(): Promise<Page> {
  if (page) return page;
  const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  page = await context.newPage();
  cdp = await page.context().newCDPSession(page);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 1280, maxHeight: 800 });
  cdp.on('Page.screencastFrame', (frame) => {
    latestFrame = frame.data;
    void cdp?.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
  });
  page.on('close', () => {
    page = null;
    cdp = null;
    latestFrame = null;
  });
  return page;
}

export async function browserNavigate(url: string): Promise<void> {
  const p = await ensurePage();
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 }).catch(() => {});
}

export async function browserFrame(): Promise<string | null> {
  await ensurePage();
  return latestFrame;
}

/** Coordenadas en píxeles CSS del viewport (igual escala que el canvas del cliente). */
export async function browserInput(action: { type: string; x?: number; y?: number; text?: string; key?: string }): Promise<void> {
  await ensurePage();
  if (!cdp) throw new Error('browser closed');
  if (action.type === 'click' && action.x != null && action.y != null) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: action.x, y: action.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: action.x, y: action.y, button: 'left', clickCount: 1 });
  } else if (action.type === 'type' && action.text) {
    for (const char of action.text) {
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', text: char });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', text: char });
    }
  } else if (action.type === 'key' && action.key) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: action.key, windowsVirtualKeyCode: specialKeyCode(action.key) });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: action.key, windowsVirtualKeyCode: specialKeyCode(action.key) });
  }
}

function specialKeyCode(key: string): number {
  const map: Record<string, number> = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
  return map[key] ?? 0;
}

export async function browserClose(): Promise<void> {
  await page?.context().browser()?.close();
  page = null;
  cdp = null;
  latestFrame = null;
}

/** git status+diff de un repo; la ruta se valida con realpath dentro de los roots. */
export async function gitDiff(repoPath: string, roots: string[]): Promise<string> {
  const { realpathSync } = await import('node:fs');
  const { isAbsolute, relative, resolve } = await import('node:path');
  const real = realpathSync(resolve(repoPath));
  const inside = roots.some((root) => {
    const rel = relative(root, real);
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
  });
  if (!inside) throw new Error('Path outside workspace roots');
  const run = (args: string[]) =>
    new Promise<string>((resolvePromise, reject) => {
      const child = spawn('git', args, { cwd: real, timeout: 15_000 });
      let out = '';
      child.stdout.on('data', (chunk) => (out += chunk));
      child.stderr.on('data', (chunk) => (out += chunk));
      child.on('error', reject);
      child.on('close', () => resolvePromise(out));
    });
  const status = await run(['status', '--short', '--branch']);
  const diff = await run(['diff', 'HEAD']);
  return `${status}\n\n${diff || '(sin cambios sin commitear)'}`.slice(0, 200_000);
}
