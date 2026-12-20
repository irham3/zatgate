import { appendFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { getChainTip, startSync } from '@ledgerhq/zcash-utils';
import { BaseError, ContractFunctionRevertedError, createPublicClient, createWalletClient, http } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from '../shared/chain.ts';
import { passAbi } from '../shared/abi.ts';
import { loadConfig } from './config.ts';
import { paymentsIn, type Payment } from './payments.ts';

const config = loadConfig();
const account = privateKeyToAccount(config.attesterKey);
const transport = http(config.rpcUrl);
const reader = createPublicClient({ chain: bscTestnet, transport });
const writer = createWalletClient({ account, chain: bscTestnet, transport });
const pass = { address: config.contract, abi: passAbi } as const;

// Bounds what a recipient contract's receive hook can cost the merchant.
const SETTLE_GAS_LIMIT = 300_000n;

// ponytail: in memory, so a restart retries each of these once.
const reverted = new Set<string>();

async function settle(payment: Payment): Promise<void> {
  if (reverted.has(payment.paymentId)) return;
  if (await reader.readContract({ ...pass, functionName: 'settled', args: [payment.paymentId] })) return;
  const price = await reader.readContract({ ...pass, functionName: 'priceZat', args: [payment.itemId] });
  if (price === 0n || payment.paidZat < price) {
    console.warn(`skip ${payment.txid}: item ${payment.itemId} costs ${price} zat, got ${payment.paidZat}`);
    return;
  }
  let request;
  try {
    ({ request } = await reader.simulateContract({
      ...pass,
      account,
      functionName: 'settle',
      args: [payment.recipient, payment.itemId, payment.paymentId, payment.orderRef],
      gas: SETTLE_GAS_LIMIT,
    }));
  } catch (error) {
    const revert = error instanceof BaseError ? error.walk((cause) => cause instanceof ContractFunctionRevertedError) : null;
    // A rotated attester key is our fault, not the order's: keep the payment for a retry.
    if (!(revert instanceof ContractFunctionRevertedError) || revert.data?.errorName === 'NotAttester') throw error;
    // This order can never settle, for example a recipient contract that rejects NFTs.
    console.warn(`skip ${payment.txid}: ${revert.shortMessage}`);
    return;
  }
  const hash = await writer.writeContract(request);
  const receipt = await reader.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') {
    // A recipient hook can pass simulation and still revert when mined. Never pay gas for it twice.
    reverted.add(payment.paymentId);
    console.warn(`skip ${payment.txid}: settle reverted in ${hash}`);
    return;
  }
  console.log(`settled zcash ${payment.txid} -> bsc ${hash}`);
  await appendFile('evidence.jsonl', `${JSON.stringify({ zcashTx: payment.txid, bscTx: hash, itemId: payment.itemId })}\n`);
}

/** Scans [from, to] and settles what it finds. Returns false if anything must be retried. */
async function scan(from: number, to: number): Promise<boolean> {
  const stream = await startSync({
    grpcUrl: config.grpcUrl,
    viewingKey: config.viewingKey,
    startHeight: from,
    endHeight: to,
    network: 'testnet',
  });
  let complete = true;
  for (let tx = await stream.next(); tx; tx = await stream.next()) {
    for (const payment of paymentsIn(tx)) {
      try {
        await settle(payment);
      } catch (error) {
        // One bad order must not block the others.
        console.error(`settle failed for ${payment.txid}:`, error instanceof Error ? error.message : error);
        complete = false;
      }
    }
  }
  return complete;
}

const attester = await reader.readContract({ ...pass, functionName: 'attester' });
if (attester !== account.address) throw new Error(`The contract expects attester ${attester}, this key is ${account.address}`);

console.log(`watching from block ${config.startHeight}, attester ${account.address}`);
// ponytail: the cursor lives in memory; a restart rescans from ZEC_START_HEIGHT and
// `settled` on chain prevents duplicates. Persist it when rescans get slow.
let next = config.startHeight;
for (;;) {
  try {
    const to = (await getChainTip(config.grpcUrl)) - config.confirmations + 1;
    if (to >= next && (await scan(next, to))) next = to + 1;
  } catch (error) {
    console.error('scan failed:', error instanceof Error ? error.message : error);
  }
  await sleep(config.pollMs);
}
