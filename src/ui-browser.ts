import { spawn } from 'node:child_process';
import type { CDPSession, Page } from 'playwright';
import { activePage, closeBrowser, openBrowserPage } from './browser.js';

/**
 * Screencast + input sobre la página del navegador singleton (browser.ts):
 * así el login hecho desde /ui/browser queda en el mismo context que usa
 * linkedin_feed. Input vía page.mouse/keyboard de Playwright (CDP crudo no
 * tipeaba bien). Un solo usuario a la vez; shortcut: polling en vez de
 * WebSocket (más simple, ~300ms), cambiar si hiciera falta stream fluido.
 */
let cdp: CDPSession | null = null;
let attachedPage: Page | null = null;
let latestFrame: string | null = null;

export async function ensureScreencast(): Promise<void> {
  const p = await activePage();
  if (cdp && attachedPage === p) return;
  await detach();
  cdp = await p.context().newCDPSession(p);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 60, maxWidth: 1280, maxHeight: 800 });
  cdp.on('Page.screencastFrame', (frame) => {
    latestFrame = frame.data;
    void cdp?.send('Page.screencastFrameAck', { sessionId: frame.sessionId });
  });
  attachedPage = p;
}

// async porque la sesión puede estar muerta (target cerrado): el send/detach
// rechaza y si queda void sin catch, la unhandledRejection tumba el proceso.
async function detach(): Promise<void> {
  const session = cdp;
  cdp = null;
  attachedPage = null;
  latestFrame = null;
  if (!session) return;
  try {
    await session.send('Page.stopScreencast');
    await session.detach();
  } catch {
    // la sesión ya estaba muerta
  }
}

/** Abre la URL por el flujo normal del singleton (valida allowlist de orígenes). */
export async function browserNavigate(url: string): Promise<string> {
  await detach();
  const result = await openBrowserPage(url);
  await ensureScreencast();
  return result;
}

export async function browserFrame(): Promise<string | null> {
  const p = await activePage();
  if (cdp && attachedPage === p) return latestFrame;
  // Página nueva (ej. tras un click que navega): re-attach para seguir viendo.
  await ensureScreencast();
  return latestFrame;
}

export async function browserInput(action: { type: string; x?: number; y?: number; text?: string; key?: string }): Promise<string> {
  const page = await activePage();
  if (action.type === 'click' && action.x != null && action.y != null) {
    await page.mouse.click(action.x, action.y);
    return `Click en ${action.x},${action.y}`;
  }
  if (action.type === 'type' && action.text) {
    await page.keyboard.type(action.text, { delay: 40 });
    return `Texto tipeado: ${action.text}`;
  }
  if (action.type === 'key' && action.key) {
    await page.keyboard.press(action.key);
    return `Tecla: ${action.key}`;
  }
  throw new Error('Acción de input no reconocida.');
}

export async function browserClose(): Promise<string> {
  await detach();
  return closeBrowser();
}

/** git status+diff de un repo; la ruta se valida con realpath dentro de los roots. */
export async function gitDiff(repoPath: string, roots: string[], file?: string): Promise<string> {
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
  const diff = await run(file ? ['diff', 'HEAD', '--', file] : ['diff', 'HEAD']);
  return `${status}\n\n${diff || '(sin cambios sin commitear)'}`.slice(0, 200_000);
}
