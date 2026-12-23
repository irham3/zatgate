// Read only. Decrypts real Zcash testnet notes with the same library call the watcher uses.
// The viewing key comes from the public BIP-39 test phrase, so anyone can repeat this. The
// payments were made by strangers and carry no Zatgate memo, so no order may come out of them.
import assert from 'node:assert/strict';
import { startSync, testDeriveKeys } from '@ledgerhq/zcash-utils';
import { paymentsIn } from '../watcher/payments.ts';

const expected = new Map([
  ['700a301643c2ff605dd0be03aa54a5b6c0c1175cdbd66a396e003f71944b50cd', 100_000],
  ['bf0ada9d6e0b3cac984274c5658afc6315e10f75ae7fe671323c937e9cf75701', 5_000_000],
  ['9b466dc2bba75fcbe94a37851665566d9d35edb34bc745ef4f184ac3e63fab75', 1_000_000],
  ['3767a3afbc82293dd3850841ce039ea57de5dd609780e7a620599d71616874e9', 25_950_000],
]);

const stream = await startSync({
  grpcUrl: process.env.ZEC_GRPC_URL ?? 'https://testnet.zec.rocks:443',
  viewingKey: testDeriveKeys(`${'abandon '.repeat(11)}about`, 0, 'testnet').ufvk,
  startHeight: 4_748_101,
  endHeight: 4_748_167,
  network: 'testnet',
});
const found = new Map<string, number>();
for (let tx = await stream.next(); tx; tx = await stream.next()) {
  const incoming = [...tx.orchardNotes, ...tx.ironwoodNotes, ...tx.saplingNotes].filter((note) => note.transferType === 'incoming');
  if (!incoming.length) continue;
  found.set(tx.txid, incoming.reduce((sum, note) => sum + note.amount, 0));
  assert.deepEqual(paymentsIn(tx), []);
  console.log(`block ${tx.blockHeight}  ${tx.txid}  ${found.get(tx.txid)} zat`);
}
assert.deepEqual(found, expected);
console.log('ok: 4 real shielded testnet payments decrypted, none mistaken for an order');
