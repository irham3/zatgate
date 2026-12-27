// Runs the real deploy script and the unmodified watcher against a throwaway local chain.
// Only the Zcash side is simulated: decrypted notes come from this file, not from a wallet.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import type { ShieldedTransaction } from '@ledgerhq/zcash-utils';
import { createPublicClient, createTestClient, createWalletClient, http, isAddress, parseAbi, toFunctionSelector, toHex } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { bscTestnet } from '../shared/chain.ts';
import { buildMemo, orderRef } from '../shared/memo.ts';
import { paymentsIn } from '../watcher/payments.ts';
import { createSettler } from '../watcher/settle.ts';
import { freePort } from './port.ts';

const port = await freePort();
const RPC = `http://127.0.0.1:${port}`;
// Anvil's public development phrase. These keys hold nothing outside the local chain.
const account = (addressIndex: number) =>
  mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex });
const [merchant, attester, stranger, buyer] = [account(0), account(1), account(2), account(3)];

const payment = (id: string, memo: string, amount: number): ShieldedTransaction => ({
  txid: id.repeat(32),
  hex: '',
  blockHeight: 1,
  blockHash: '',
  blockTime: 0,
  fee: 10_000,
  transparentOut: 0,
  hasTransparentInputs: false,
  saplingNotes: [],
  orchardNotes: [{ transferType: 'incoming', amount, memo, pool: 'orchard', isSpent: false }],
  ironwoodNotes: [],
});
const order = (itemId: number, nonce: string) => buildMemo({ itemId, recipient: buyer.address, nonce });
const dayPass = order(1, '00000000000000a1');
const fullPass = order(2, '00000000000000b2');
const underpaid = order(1, '00000000000000c3');
const paid = payment('aa', dayPass, 100_000);
const received = [
  paid,
  paid,
  payment('cc', underpaid, 99_999),
  payment('dd', 'thanks!', 100_000),
  payment('bb', fullPass, 300_000),
];

// The first scan breaks off the way the library does it: the stream just ends, and only stats() fails.
const fakeZcash = `let scans = 0;
export const getChainTip = async () => 1;
export const orchardAddressFromUfvk = () => 'utest1simulated';
export const startSync = async () => { const queue = ++scans === 2 ? ${JSON.stringify(received)} : []; const broken = scans === 1; return { next: async () => queue.shift() ?? null, stats: async () => { if (broken) throw new Error('the server hung up'); return { blocksScanned: 1 }; } }; };`;
const asModule = (source: string) => `data:text/javascript,${encodeURIComponent(source)}`;
const hook = asModule(`import { registerHooks } from 'node:module';
registerHooks({ resolve: (name, context, next) => name === '@ledgerhq/zcash-utils' ? { url: ${JSON.stringify(asModule(fakeZcash))}, shortCircuit: true } : next(name, context) });`);

const workdir = mkdtempSync(join(tmpdir(), 'zatgate-'));
const anvil = spawn('anvil', ['--chain-id', String(bscTestnet.id), '--port', String(port), '--silent'], { stdio: 'inherit' });

function watch(contract: string, key: ReturnType<typeof account>) {
  const secret = key.getHdKey().privateKey;
  assert(secret);
  const child = spawn(process.execPath, ['--import', hook, resolve('watcher/main.ts')], {
    cwd: workdir,
    env: {
      PATH: process.env.PATH,
      ZEC_UFVK: 'uviewtest1simulated',
      ZEC_START_HEIGHT: '1',
      PASS_ADDRESS: contract,
      ATTESTER_PRIVATE_KEY: toHex(secret),
      BSC_RPC_URL: RPC,
      POLL_SECONDS: '1',
    },
  });
  let log = '';
  child.stdout.on('data', (chunk) => (log += chunk));
  child.stderr.on('data', (chunk) => (log += chunk));
  return { child, log: () => log };
}

async function until(done: () => boolean, what: string) {
  for (let i = 0; i < 150; i++) {
    if (done()) return;
    await sleep(100);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

try {
  const chain = createPublicClient({ chain: bscTestnet, transport: http(RPC, { retryCount: 20, retryDelay: 100 }) });
  assert.equal(await chain.getChainId(), 97);

  const deployed = execFileSync(
    'forge',
    ['script', 'contracts/script/Deploy.s.sol', '--root', 'contracts', '--rpc-url', RPC, '--unlocked', '--sender', merchant.address, '--broadcast'],
    { env: { ...process.env, ATTESTER_ADDRESS: attester.address }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  const contract = /ShieldedPass (0x\w{40})/.exec(deployed)?.[1] ?? '';
  assert(isAddress(contract));
  console.log(`deployed with script/Deploy.s.sol at ${contract}`);

  const wrong = watch(contract, stranger);
  await until(() => wrong.child.exitCode !== null, 'the wrong key to be refused');
  assert.notEqual(wrong.child.exitCode, 0);
  assert.match(wrong.log(), /The contract expects attester/);
  console.log('a watcher with the wrong key refuses to start');

  const watcher = watch(contract, attester);
  await until(() => watcher.log().split('settled zcash').length === 3, `two settlements, got:\n${watcher.log()}`);
  // One more poll, so a late duplicate would show.
  await sleep(1500);
  watcher.child.kill();
  console.log(watcher.log().trim());

  const abi = parseAbi([
    'function totalMinted() view returns (uint256)',
    'function ownerOf(uint256) view returns (address)',
    'function itemOf(uint256) view returns (uint32)',
    'function passOfOrder(bytes32) view returns (uint256)',
  ]);
  const pass = { address: contract, abi } as const;
  assert.equal(await chain.readContract({ ...pass, functionName: 'totalMinted' }), 2n);
  for (const [memo, itemId] of [[dayPass, 1], [fullPass, 2]] as const) {
    const tokenId = await chain.readContract({ ...pass, functionName: 'passOfOrder', args: [orderRef(memo)] });
    assert.equal(await chain.readContract({ ...pass, functionName: 'ownerOf', args: [tokenId] }), buyer.address);
    assert.equal(await chain.readContract({ ...pass, functionName: 'itemOf', args: [tokenId] }), itemId);
  }
  assert.equal(await chain.readContract({ ...pass, functionName: 'passOfOrder', args: [orderRef(underpaid)] }), 0n);
  assert.match(watcher.log(), /scan failed: the server hung up/);
  assert.match(watcher.log(), /item 1 costs 100000 zat, got 99999/);
  assert.equal(readFileSync(join(workdir, 'evidence.jsonl'), 'utf8').trim().split('\n').length, 2);
  console.log('ok: 5 incoming payments, 2 passes. The repeat, the underpayment and the stray memo minted nothing');

  const attesterKey = attester.getHdKey().privateKey;
  assert(attesterKey);
  const settler = createSettler({ rpcUrls: [RPC], contract, attesterKey: toHex(attesterKey) });
  const node = createTestClient({ chain: bscTestnet, mode: 'anvil', transport: http(RPC) });
  const sentSoFar = (): Promise<number> => chain.getTransactionCount({ address: attester.address, blockTag: 'pending' });
  const hostile = '0x00000000000000000000000000000000000bad01';
  /** A recipient whose hook reverts with the contract's own error, to look like a rotated key. */
  const forgery = `0x63${toFunctionSelector('NotAttester()').slice(2)}5f526004601cfd` as const;
  const paidBy = (id: string, nonce: string) => {
    const [found] = paymentsIn(id.repeat(32), [{ memo: buildMemo({ itemId: 1, recipient: hostile, nonce }), zat: 100_000n }]);
    assert(found);
    return found;
  };
  const before = await sentSoFar();

  await node.setCode({ address: hostile, bytecode: forgery });
  assert.equal((await settler.settle(paidBy('e1', '00000000000000e1'))).state, 'rejected');
  assert.equal(await sentSoFar(), before);
  console.log('ok: a recipient that forges NotAttester is refused before any gas is spent');

  await node.setCode({ address: hostile, bytecode: '0x' });
  await node.setAutomine(false);
  const trap = paidBy('e2', '00000000000000e2');
  const first = settler.settle(trap);
  for (let i = 0; i < 50 && (await sentSoFar()) === before; i++) await sleep(100);
  await assert.rejects(settler.settle(trap), /not mined yet/);
  await node.setCode({ address: hostile, bytecode: forgery });
  await node.mine({ blocks: 1 });
  await node.setAutomine(true);
  assert.equal((await first).state, 'rejected');
  assert.equal((await settler.settle(trap)).state, 'rejected');
  assert.equal(await sentSoFar(), before + 1);
  console.log('ok: a payment that reverts when mined costs gas once, however often it is retried');

  await node.setCode({ address: hostile, bytecode: '0x' });
  await node.setAutomine(false);
  const dropped = paidBy('e3', '00000000000000e3');
  const waiting = settler.settle(dropped);
  for (let i = 0; i < 50 && (await sentSoFar()) === before + 1; i++) await sleep(100);
  const { transactions } = await chain.getBlock({ blockTag: 'pending' });
  const [lost] = transactions;
  assert(lost);
  await node.dropTransaction({ hash: lost });
  const resent = settler.settle(dropped);
  for (let i = 0; i < 50 && (await sentSoFar()) === before + 1; i++) await sleep(100);
  await node.mine({ blocks: 1 });
  await node.setAutomine(true);
  const outcomes = await Promise.all([waiting, resent]);
  assert.deepEqual(outcomes, [{ state: 'settled', bscTx: lost }, { state: 'settled', bscTx: lost }]);
  assert.equal(await sentSoFar(), before + 2);
  console.log('ok: a transaction the node lost is sent again as it was signed');

  await node.setAutomine(false);
  const beaten = paidBy('e4', '00000000000000e4');
  const slow = settler.settle(beaten);
  for (let i = 0; i < 50 && (await sentSoFar()) === before + 2; i++) await sleep(100);
  const rival = createWalletClient({ account: attester, chain: bscTestnet, transport: http(RPC) });
  await rival.sendTransaction({ to: attester.address, value: 0n, nonce: before + 2, gasPrice: 50_000_000_000n });
  await node.mine({ blocks: 1 });
  await node.setAutomine(true);
  const early = await Promise.race([slow.then(({ state }) => state), sleep(6000, 'no answer')]);
  assert.equal(early, 'no answer');
  assert.equal((await settler.settle(beaten)).state, 'settled');
  assert.equal(await sentSoFar(), before + 4);
  slow.catch(() => undefined);
  console.log('ok: another transaction with the same nonce does not count as the settlement');
} finally {
  anvil.kill();
  rmSync(workdir, { recursive: true, force: true });
}
// One call above still waits for a transaction that will never come.
process.exit();
