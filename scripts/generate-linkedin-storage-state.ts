// Genera el storage state de LinkedIn (cookies + localStorage) para
// WORKSPACE_MCP_BROWSER_STORAGE_STATE. Abre un navegador headed: logueate a
// LinkedIn en la ventana que se abre, volvé a la terminal y apretá Enter.
// shortcut: el challenge anti-bot de LinkedIn no se automatiza, por eso es manual y headed.
import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const OUT_FILE = process.argv[2] ?? '.linkedin-state.json';

const browser = await chromium.launch({
  headless: false,
  args: ['--disable-dev-shm-usage'],
});
const context = await browser.newContext();
const page = await context.newPage();
await page.goto('https://www.linkedin.com/login');

console.log(`Logueate a LinkedIn en la ventana abierta. Cuando veas tu feed, volvé acá y apretá Enter.`);
await new Promise((r) => process.stdin.once('data', r));

const state = await context.storageState();
await writeFile(OUT_FILE, JSON.stringify(state));
await browser.close();

console.log(`Storage state guardado en ${OUT_FILE}.`);
console.log(`Cargalo en el MCP, ej: WORKSPACE_MCP_BROWSER_STORAGE_STATE="$(cat ${OUT_FILE})"`);
