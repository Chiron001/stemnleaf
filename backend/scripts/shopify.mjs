// Runs Admin GraphQL through the Shopify CLI sign-in, so no token is ever stored in this project.
// Sign in once: shopify store auth --store <store> --scopes <scopes>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const env = new URL('../.env', import.meta.url);
if (fs.existsSync(env)) process.loadEnvFile(env);
const store = process.env.SHOPIFY_STORE;
if (!/^[a-z0-9-]+\.myshopify\.com$/.test(store || '')) { console.error('Set SHOPIFY_STORE in backend/.env, for example SHOPIFY_STORE=my-shop.myshopify.com'); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));

export function gql(query, variables = {}) {
  const q = path.join(dir, 'q.graphql'), v = path.join(dir, 'v.json');
  fs.writeFileSync(q, query); fs.writeFileSync(v, JSON.stringify(variables));
  const write = /^\s*mutation/.test(query) ? '--allow-mutations' : '';
  const r = spawnSync(`shopify store execute --store ${store} --no-input --json ${write} --query-file "${q}" --variable-file "${v}"`, { shell: true, encoding: 'utf8', timeout: 120000, maxBuffer: 5e7 });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || 'No output').split('\n').filter((l) => !l.includes('"type":"progress"')).join('\n').slice(-2000));
  const j = JSON.parse(r.stdout);
  return j.data || j;
}
// Runs a mutation with one root field and stops on any user error.
export function mutate(query, variables) {
  const out = Object.values(gql(query, variables))[0];
  if (out.userErrors?.length) throw new Error(JSON.stringify(out.userErrors, null, 1));
  return out;
}
export const read = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
