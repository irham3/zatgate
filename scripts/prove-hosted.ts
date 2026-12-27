// Runs the hosted watcher in Cloudflare's local runtime against a throwaway BSC chain, with the
// real Zcash testnet payment of 26 December 2026. It needs the viewing key that received it:
//   ZEC_UFVK=uviewtest1… npm run prove:hosted
// The key stays on this machine, in a temporary file that is deleted at the end.
import assert from 'node:assert/strict';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { createPublicClient, createWalletClient, http, isAddress, parseAbi, toHex } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { bscTestnet } from '../shared/chain.ts';
import { freePort } from './port.ts';

const viewingKey = process.env.ZEC_UFVK;
assert(viewingKey, 'Set ZEC_UFVK to the viewing key that received the payment');

const [rpcPort, watcherPort, explorerPort] = [await freePort(), await freePort(), await freePort()];
const RPC = `http://127.0.0.1:${rpcPort}`;
const WATCHER = `http://127.0.0.1:${watcherPort}`;
const SITE = 'https://zatgate.pages.dev';
const txid = 'bf3c36b53a1ca5e6606344e22180d25c2310107f55a04248fface2ed8d51a805';
const memo = 'zg1:1:0x90C1AC6088947e360678d974c5e8e9e88Da33FcB:1d3d39ed80eb8310';

// Anvil's public development phrase. These keys hold nothing outside the local chain.
const account = (addressIndex: number) => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex });
const [merchant, attester] = [account(0), account(1)];
const attesterKey = attester.getHdKey().privateKey;
assert(attesterKey);

const abi = parseAbi(['function totalMinted() view returns (uint256)', 'function ownerOf(uint256) view returns (address)', 'function setPrice(uint32, uint64)']);
const chain = createPublicClient({ chain: bscTestnet, transport: http(RPC, { retryCount: 20, retryDelay: 100 }) });
const wallet = createWalletClient({ account: merchant, chain: bscTestnet, transport: http(RPC) });

/** Passes questions on to the real explorer, except while the test wants the payment to look unmined. */
let mined = false;
const explorer = createServer((request, response) => {
  void (async () => {
    const answer = mined ? await fetch(`https://api.testnet.cipherscan.app${request.url}`) : new Response('{}', { status: 404 });
    response.writeHead(answer.status, { 'content-type': 'application/json' });
    response.end(await answer.text());
  })();
});

const workdir = mkdtempSync(join(tmpdir(), 'zatgate-hosted-'));
let watcher: ChildProcess | undefined;

async function startWatcher(variables: Record<string, string>): Promise<void> {
  watcher?.kill();
  await sleep(1000);
  const file = join(workdir, 'vars');
  writeFileSync(file, Object.entries(variables).map(([key, value]) => `${key}=${value}\n`).join(''), { mode: 0o600 });
  watcher = spawn(resolve('node_modules/.bin/wrangler'), ['dev', '-c', 'hosted/wrangler.jsonc', '--port', String(watcherPort), '--env-file', file, '--persist-to', workdir, '--show-interactive-dev-session=false'], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, ZEC_UFVK: '', WRANGLER_HIDE_BANNER: 'true', WRANGLER_SEND_METRICS: 'false' },
  });
  for (let i = 0; i < 60; i++) {
    if (await fetch(`${WATCHER}/status`).then(({ ok }) => ok, () => false)) return;
    await sleep(500);
  }
  throw new Error('The local watcher did not start');
}

const status = async (): Promise<Record<string, unknown>> => (await fetch(`${WATCHER}/status`)).json() as Promise<Record<string, unknown>>;
const send = (body: unknown, origin = SITE): Promise<Response> =>
  fetch(`${WATCHER}/payments`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body) });
const stateOf = async (body: unknown): Promise<unknown> => ((await (await send(body)).json()) as { state: unknown }).state;

const anvil = spawn('anvil', ['--chain-id', '97', '--port', String(rpcPort), '--silent'], { stdio: 'inherit' });
explorer.listen(explorerPort, '127.0.0.1');
try {
  assert.equal(await chain.getChainId(), 97);
  const deployed = execFileSync(
    'forge',
    ['script', 'contracts/script/Deploy.s.sol', '--root', 'contracts', '--rpc-url', RPC, '--unlocked', '--sender', merchant.address, '--broadcast'],
    { env: { ...process.env, ATTESTER_ADDRESS: attester.address }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const contract = /ShieldedPass (0x\w{40})/.exec(deployed)?.[1] ?? '';
  assert(isAddress(contract));
  const pass = { address: contract, abi } as const;
  const minted = (): Promise<bigint> => chain.readContract({ ...pass, functionName: 'totalMinted' });
  const setPrice = async (zat: bigint): Promise<void> => {
    await chain.waitForTransactionReceipt({ hash: await wallet.writeContract({ ...pass, functionName: 'setPrice', args: [1, zat] }) });
  };
  const settings = { PASS_ADDRESS: contract, BSC_RPC_URLS: RPC, EXPLORER_URL: `http://127.0.0.1:${explorerPort}` };

  await startWatcher(settings);
  assert.deepEqual(await status(), { open: false, reason: 'setup' });
  assert.equal(await stateOf({ txid, memo }), 'waiting');
  console.log('without its keys the till is closed and says so');

  await startWatcher({ ...settings, ZEC_UFVK: viewingKey, ATTESTER_PRIVATE_KEY: toHex(attesterKey) });
  const open = await status();
  assert.equal(open.open, true);
  assert.match(String(open.merchant), /^utest1/);
  console.log('with its keys the till is open');

  assert.equal((await send({ txid: 'nonsense', memo })).status, 400);
  assert.equal((await send({ txid, memo: 'hello' })).status, 400);
  assert.equal((await send({ txid, memo, more: 'x'.repeat(500) })).status, 400);
  assert.equal((await send({ txid, memo }, 'https://example.com')).headers.get('access-control-allow-origin'), null);
  assert.equal((await send({ txid, memo })).headers.get('access-control-allow-origin'), SITE);

  mined = true;
  assert.equal(await stateOf({ txid, memo: memo.replace('8310', '8311') }), 'unmatched');
  await setPrice(100_001n);
  assert.equal(await stateOf({ txid, memo }), 'short');
  assert.equal(await minted(), 0n);
  console.log('a wrong memo and a payment below the price mint nothing');

  await setPrice(100_000n);
  mined = false;
  assert.equal(await stateOf({ txid, memo }), 'waiting');
  mined = true;
  for (let i = 0; i < 80 && (await minted()) === 0n; i++) await sleep(1000);
  assert.equal(await minted(), 1n);
  assert.equal(await chain.readContract({ ...pass, functionName: 'ownerOf', args: [1n] }), '0x90C1AC6088947e360678d974c5e8e9e88Da33FcB');
  console.log('a payment reported early was settled later without the page');

  assert.equal(await stateOf({ txid, memo }), 'settled');
  assert.equal(await minted(), 1n);
  const answers = await Promise.all(Array.from({ length: 100 }, () => send({ txid: '0'.repeat(64), memo })));
  assert(answers.some(({ status: code }) => code === 429));
  console.log('ok: one real Zcash payment, one pass. Repeats mint nothing, and a flood is refused');
} finally {
  watcher?.kill();
  explorer.close();
  anvil.kill();
  rmSync(workdir, { recursive: true, force: true });
}
