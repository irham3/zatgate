import { appendFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { getChainTip, startSync } from '@ledgerhq/zcash-utils';
import { loadConfig } from './config.ts';
import { incomingNotes, paymentsIn, readAll, type Payment } from './payments.ts';
import { createSettler } from './settle.ts';

const config = loadConfig();
const settler = createSettler({ rpcUrls: [config.rpcUrl], contract: config.contract, attesterKey: config.attesterKey });

// ponytail: in memory, so a restart tries each of these once more.
const rejected = new Set<string>();

async function settle(payment: Payment): Promise<void> {
  if (rejected.has(payment.paymentId)) return;
  const outcome = await settler.settle(payment);
  if (outcome.state === 'short') {
    console.warn(`skip ${payment.txid}: item ${payment.itemId} costs ${outcome.price} zat, got ${payment.paidZat}`);
  } else if (outcome.state === 'rejected') {
    rejected.add(payment.paymentId);
    console.warn(`skip ${payment.txid}: ${outcome.reason}`);
  } else if (outcome.state === 'settled') {
    console.log(`settled zcash ${payment.txid} -> bsc ${outcome.bscTx}`);
    await appendFile('evidence.jsonl', `${JSON.stringify({ zcashTx: payment.txid, bscTx: outcome.bscTx, itemId: payment.itemId })}\n`);
  }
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
  for await (const tx of readAll(stream, to - from + 1)) {
    for (const payment of paymentsIn(tx.txid, incomingNotes(tx))) {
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

const attester = await settler.attester();
if (attester !== settler.address) throw new Error(`The contract expects attester ${attester}, this key is ${settler.address}`);

console.log(`watching from block ${config.startHeight}, watcher ${settler.address}, contract ${config.contract}`);
// ponytail: the cursor lives in memory; a restart rescans from ZEC_START_HEIGHT and
// `settled` on chain prevents duplicates. Persist it when rescans get slow.
let next = config.startHeight;
for (;;) {
  try {
    const to = (await getChainTip(config.grpcUrl)) - config.confirmations + 1;
    if (to >= next && (await scan(next, to))) next = to + 1;
    else if (next === config.startHeight && to < next) console.warn(`waiting: ZEC_START_HEIGHT is ${next}, and the newest block is ${to}`);
  } catch (error) {
    console.error('scan failed:', error instanceof Error ? error.message : error);
  }
  await sleep(config.pollMs);
}
