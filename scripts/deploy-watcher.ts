// Puts the watcher online and opens the public checkout. One command: npm run watcher:deploy
// Needs a Cloudflare account; Wrangler opens the sign-in page itself. The two keys come from .env,
// or are asked for here. They go to Cloudflare as Worker secrets and are never printed.
// `npm run watcher:deploy -- --dry-run` checks the keys and builds everything without uploading.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { formatEther, isAddress, isHex } from 'viem';
import { initSync, merchantAddress } from '../hosted/reader/pkg/zec_reader.js';
import deployment from '../shared/deployment.json' with { type: 'json' };
import type { TillStatus } from '../shared/till.ts';
import { createSettler } from '../watcher/settle.ts';

const DEPLOYMENT = 'shared/deployment.json';
const POLICIES = ['web/public/_headers', 'vercel.json'];
const PAGES_PROJECT = 'zatgate';
const dryRun = process.argv.includes('--dry-run');

const run = (command: string, args: string[], env: Record<string, string> = {}): void => {
  try {
    execFileSync(command, args, { stdio: 'inherit', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true', ...env } });
  } catch {
    throw new Error(`"${[command, ...args.slice(0, 2)].join(' ')}" failed. Its own message is above`);
  }
};

async function secret(name: string, question: string): Promise<string> {
  const known = process.env[name];
  if (known) return known;
  if (!process.stdin.isTTY) throw new Error(`Set ${name} in .env, or run this in a terminal`);
  process.stdout.write(`${question} (it will not be shown): `);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: silent, terminal: true });
  const answer = (await prompt.question('')).trim();
  prompt.close();
  process.stdout.write('\n');
  return answer;
}

function setting(name: string): string {
  const value = new RegExp(`"${name}": "([^"]+)"`).exec(readFileSync('hosted/wrangler.jsonc', 'utf8'))?.[1];
  if (!value) throw new Error(`hosted/wrangler.jsonc has no ${name}`);
  return value;
}

/** The Worker's own reader opens the key, so a key that passes here also works there. */
function checkViewingKey(viewingKey: string): void {
  initSync({ module: readFileSync('hosted/reader/pkg/zec_reader_bg.wasm') });
  try {
    merchantAddress(viewingKey);
  } catch {
    throw new Error('ZEC_UFVK is not a whole Zcash testnet viewing key. It starts with uviewtest1');
  }
}

/** Stops here, before anything is uploaded, when the keys cannot work. */
async function checkKeys(viewingKey: string, attesterKey: string): Promise<void> {
  checkViewingKey(viewingKey);
  if (!isHex(attesterKey) || attesterKey.length !== 66) throw new Error('ATTESTER_PRIVATE_KEY must be 0x and 64 characters');
  const contract = setting('PASS_ADDRESS');
  if (!isAddress(contract)) throw new Error('PASS_ADDRESS in hosted/wrangler.jsonc is not an address');
  const settler = createSettler({ rpcUrls: setting('BSC_RPC_URLS').split(','), contract, attesterKey });
  const [attester, balance] = await Promise.all([settler.attester(), settler.balance()]);
  if (attester !== settler.address) throw new Error(`The contract expects the key of ${attester}. This key belongs to ${settler.address}`);
  console.log(`Keys fit the contract. The watcher ${settler.address} holds ${formatEther(balance)} tBNB for gas.`);
}

function deployWorker(secrets: Record<string, string>): string {
  const folder = mkdtempSync(join(tmpdir(), 'zatgate-deploy-'));
  const secretsFile = join(folder, 'secrets.json');
  const report = join(folder, 'report.ndjson');
  // Ctrl+C then only stops Wrangler, and the secrets file is still removed below.
  const stay = (): void => undefined;
  process.on('SIGINT', stay);
  try {
    writeFileSync(secretsFile, JSON.stringify(secrets), { mode: 0o600 });
    const args = ['wrangler', 'deploy', '-c', 'hosted/wrangler.jsonc', '--secrets-file', secretsFile];
    run('npx', dryRun ? [...args, '--dry-run'] : args, { WRANGLER_OUTPUT_FILE_PATH: report });
    if (dryRun) return 'https://zatgate-watcher.example.workers.dev';
    const url = /https:\/\/[a-z0-9.-]+\.workers\.dev/.exec(readFileSync(report, 'utf8'))?.[0];
    if (!url) throw new Error('Wrangler did not report the address of the Worker');
    return url;
  } finally {
    rmSync(folder, { recursive: true, force: true });
    process.off('SIGINT', stay);
  }
}

async function waitUntilOpen(url: string): Promise<void> {
  let last = 'no answer yet';
  for (let i = 0; i < 24; i++) {
    try {
      const status = (await (await fetch(`${url}/status`)).json()) as TillStatus;
      if (status.open) return;
      last = status.reason;
    } catch {
      // A new workers.dev address takes a moment to answer.
    }
    await sleep(5000);
  }
  throw new Error(`The watcher is online at ${url} but closed: ${last}`);
}

/** Lets the page call this watcher and no other host. */
function allowOnSite(url: string): string[] {
  const old = deployment.watcher as string | null;
  const changed = POLICIES.map((file) => {
    const text = readFileSync(file, 'utf8');
    const next = old ? text.replaceAll(old, url) : text.replace("connect-src 'self'", `connect-src 'self' ${url}`);
    if (!next.includes(url)) throw new Error(`${file} has no connect-src to extend`);
    return [file, next] as const;
  });
  for (const [file, text] of changed) writeFileSync(file, text);
  writeFileSync(DEPLOYMENT, `${JSON.stringify({ watcher: url }, null, 2)}\n`);
  return [...POLICIES, DEPLOYMENT];
}

let next = 'Nothing was uploaded and the site is unchanged. Fix this, then run the same command again.';

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const ZEC_UFVK = await secret('ZEC_UFVK', "The merchant's Zcash viewing key");
  const ATTESTER_PRIVATE_KEY = await secret('ATTESTER_PRIVATE_KEY', "The watcher's testnet key");
  await checkKeys(ZEC_UFVK, ATTESTER_PRIVATE_KEY);
  const url = deployWorker({ ZEC_UFVK, ATTESTER_PRIVATE_KEY });
  if (dryRun) {
    run('npm', ['run', 'build']);
    console.log('Dry run finished. Nothing was uploaded and no file changed.');
    return;
  }
  next = 'The watcher is uploaded, but the site does not use it yet. Run the same command again.';
  await waitUntilOpen(url);
  const files = allowOnSite(url);
  run('npm', ['run', 'build']);
  run('npx', ['wrangler', 'pages', 'deploy', 'dist', '--project-name', PAGES_PROJECT, '--branch', 'main', '--commit-dirty=true']);
  console.log(`The checkout is open at https://zatgate.pages.dev/checkout.html\nCommit ${files.join(', ')} so later builds keep it open.`);
}

try {
  await main();
} catch (error) {
  console.error(`\nStopped: ${error instanceof Error ? error.message : String(error)}\n${next}`);
  process.exitCode = 1;
}
