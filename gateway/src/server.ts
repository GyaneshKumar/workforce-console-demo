import { createApp } from './app.ts';
import { loadEnvFiles, readConfig } from './config.ts';

loadEnvFiles();
const config = readConfig();
const app = createApp(config);

// Bound to localhost only: the gateway holds sandbox keys.
if (config.host !== '127.0.0.1' && !config.mcpToken) {
  console.error('Refusing to listen beyond localhost without MCP_TOKEN set.');
  process.exit(1);
}
app.listen(config.port, config.host, () => {
  const odoo = config.odoo.url && config.odoo.apiKey ? config.odoo.url : 'not configured';
  console.log(`Integration gateway on http://${config.host}:${config.port} · Odoo: ${odoo}`);
});
