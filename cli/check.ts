import assert from 'node:assert/strict';
import { startSync, testDeriveKeys } from '@ledgerhq/zcash-utils';
import { createPublicClient, http } from 'viem';
import { passAbi } from '../shared/abi.ts';
import { bscTestnet } from '../shared/chain.ts';
import { orderRef, parseMemo, paymentId } from '../shared/memo.ts';
import { incomingNotes, paymentsIn, readAll } from '../watcher/payments.ts';

/** Strangers sent these to the wallet of the public BIP-39 test phrase, so anyone can repeat this. */
const STRANGERS = new Map([
  ['700a301643c2ff605dd0be03aa54a5b6c0c1175cdbd66a396e003f71944b50cd', 100_000n],
  ['bf0ada9d6e0b3cac984274c5658afc6315e10f75ae7fe671323c937e9cf75701', 5_000_000n],
  ['9b466dc2bba75fcbe94a37851665566d9d35edb34bc745ef4f184ac3e63fab75', 1_000_000n],
  ['3767a3afbc82293dd3850841ce039ea57de5dd609780e7a620599d71616874e9', 25_950_000n],
]);

/** The blocks that hold them. */
const [FIRST, LAST] = [4_748_101, 4_748_167];

/** Our own payment of 26 December 2026. A memo is private in normal use; this one is published so both hashes can be recomputed. */
const LIVE = {
  zcashTx: 'bf3c36b53a1ca5e6606344e22180d25c2310107f55a04248fface2ed8d51a805',
  bscTx: '0xfec694f8c24ae530c2c2b3f75503043b8fb252bc9fc516a564f6997ad26aaed8',
  memo: 'zg1:1:0x90C1AC6088947e360678d974c5e8e9e88Da33FcB:1d3d39ed80eb8310',
  address: '0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C',
} as const;

/** Decrypts four real shielded payments with the watcher's own library. */
async function readZcash(): Promise<void> {
  const stream = await startSync({
    grpcUrl: process.env.ZEC_GRPC_URL ?? 'https://testnet.zec.rocks:443',
    viewingKey: testDeriveKeys(`${'abandon '.repeat(11)}about`, 0, 'testnet').ufvk,
    startHeight: FIRST,
    endHeight: LAST,
    network: 'testnet',
  });
  const found = new Map<string, bigint>();
  for await (const tx of readAll(stream, LAST - FIRST + 1)) {
    const incoming = incomingNotes(tx);
    if (!incoming.length) continue;
    found.set(tx.txid, incoming.reduce((sum, { zat }) => sum + zat, 0n));
    // They carry no Zatgate memo, so no order may come out of them.
    assert.deepEqual(paymentsIn(tx.txid, incoming), []);
    console.log(`  block ${tx.blockHeight}  ${tx.txid}  ${found.get(tx.txid)} zat`);
  }
  assert.deepEqual(found, STRANGERS);
  console.log('ok: 4 shielded payments decrypted, none mistaken for an order');
}

/** Checks that the contract recorded our payment once. The memo inside the Zcash transaction needs our key to read. */
async function readContract(): Promise<void> {
  const { address, memo, bscTx, zcashTx } = LIVE;
  const contract = { address, abi: passAbi } as const;
  const order = parseMemo(memo);
  assert(order);
  const client = createPublicClient({ chain: bscTestnet, transport: http(process.env.BSC_RPC_URL) });
  const receipt = await client.getTransactionReceipt({ hash: bscTx });
  const token = await client.readContract({ ...contract, functionName: 'passOfOrder', args: [orderRef(memo)] });
  assert.equal(receipt.status, 'success');
  assert.equal(await client.readContract({ ...contract, functionName: 'settled', args: [paymentId(zcashTx, memo)] }), true);
  assert.equal(await client.readContract({ ...contract, functionName: 'ownerOf', args: [token] }), order.recipient);
  console.log(`ok: Zcash payment ${zcashTx} is settled, and pass ${token} belongs to ${order.recipient}`);
}

/** Read only, on both public testnets. Needs no key. */
export async function check(): Promise<void> {
  console.log('Reading Zcash testnet with the public test key');
  await readZcash();
  console.log('Reading the pass contract on BSC testnet');
  await readContract();
}
