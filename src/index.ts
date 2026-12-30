import { serve } from '@hono/node-server';
import { config } from './config.js';
import { createApp } from './server.js';
import { createUiApp } from './ui.js';

const app = createApp();
app.route('/', createUiApp());

serve({ fetch: app.fetch, hostname: config.host, port: config.port }, (info) => {
  console.log(`workspace-mcp listening on ${config.host}:${info.port} (${config.readOnly ? 'solo lectura' : 'lectura y escritura'}; terminal ${config.terminalEnabled && !config.readOnly ? 'habilitada' : 'deshabilitada'})`);
  for (const root of config.roots) {
    console.log(`  root: ${root}`);
  }
});
