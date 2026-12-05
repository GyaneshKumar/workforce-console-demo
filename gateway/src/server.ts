import { createApp } from './app.ts';
import { loadEnvFiles, readConfig } from './config.ts';

loadEnvFiles();
const config = readConfig();
const app = createApp(config);

// Bound to localhost only: the gateway holds sandbox keys.
app.listen(config.port, '127.0.0.1', () => {
  const odoo = config.odoo.url && config.odoo.apiKey ? config.odoo.url : 'not configured';
  console.log(`Integration gateway on http://127.0.0.1:${config.port} · Odoo: ${odoo}`);
});
