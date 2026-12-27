import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ShieldedNote, ShieldedTransaction } from '@ledgerhq/zcash-utils';
import { createLimiter, visitorKey } from '../hosted/limits.ts';
import { fetchMined, parseRawTransaction } from '../hosted/zcash.ts';
import { buildMemo, parseMemo } from '../shared/memo.ts';
import { incomingNotes, paymentsIn, readAll, type Scan } from '../watcher/payments.ts';

const recipient = '0x52908400098527886E0F7030069857D2E4169EE7';
const memo = buildMemo({ itemId: 1, recipient, nonce: '00112233445566aa' });

test('memo round-trips and rejects anything malformed', () => {
  assert.deepEqual(parseMemo(memo), { itemId: 1, recipient, nonce: '00112233445566aa' });
  for (const bad of ['', `${memo} `, memo.replace('zg1', 'zg2'), memo.replace(':1:', ':0:'), memo.replace('E7:', 'e7:')]) {
    assert.equal(parseMemo(bad), null, bad);
  }
});

test('only incoming notes with an order memo count as payment', () => {
  const note = (transferType: string, amount: number, text = memo): ShieldedNote => ({
    transferType,
    amount,
    memo: text,
    pool: 'orchard',
    isSpent: false,
  });
  const tx: ShieldedTransaction = {
    txid: 'ab'.repeat(32),
    hex: '',
    blockHeight: 1,
    blockHash: '',
    blockTime: 0,
    fee: 10_000,
    transparentOut: 0,
    hasTransparentInputs: false,
    saplingNotes: [],
    orchardNotes: [note('incoming', 60_000), note('internal', 9_000_000)],
    ironwoodNotes: [note('incoming', 40_000), note('outgoing', 5), note('incoming', 5, 'hello')],
  };
  assert.deepEqual(
    paymentsIn(tx.txid, incomingNotes(tx)).map((payment) => [payment.recipient, payment.paidZat]),
    [[recipient, 100_000n]],
  );
});

test('a scan that broke off is not taken for a finished one', async () => {
  const scan = (stats: Scan['stats']) => readAll({ next: () => Promise.resolve(null), stats }, 5).next();
  const read = (blocksScanned: number) => () => Promise.resolve({ blocksScanned, elapsedMs: 1, spentKnownNullifiers: [] });
  await assert.rejects(scan(() => Promise.reject(new Error('stream error'))), /stream error/);
  await assert.rejects(scan(read(4)), /only 4 of 5 blocks/);
  assert.equal((await scan(read(5))).done, true);
});

test('the addresses of one IPv6 network share one allowance', () => {
  assert.equal(visitorKey('2001:db8:0:1::5'), visitorKey('2001:0db8:0000:0001:ffff::9'));
  assert.notEqual(visitorKey('2001:db8:0:1::5'), visitorKey('2001:db8:0:2::5'));
  assert.equal(visitorKey('::ffff:192.0.2.1'), visitorKey('192.0.2.1'));
  assert.notEqual(visitorKey('192.0.2.1'), visitorKey('192.0.2.2'));
  const allow = createLimiter({ perVisitor: 1, total: 9, windowMs: 1000 });
  assert.deepEqual([allow('2001:db8::1', 0), allow('2001:db8::2', 0), allow('2001:db8::2', 1000)], [true, false, true]);
});

test('an unmined transaction never looks mined', async (t) => {
  assert.equal(parseRawTransaction(Uint8Array.of(10, 1, 7, 16, 0))?.height, 0);
  assert.equal(parseRawTransaction(Uint8Array.of(10, 1, 7, 16, 255, 255, 255, 255, 255, 255, 255, 255, 255, 1))?.height, 0);
  const answers = [{ blockHeight: null }, { blockHeight: 0 }, { blockHeight: '5' }];
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ isCanonical: true, confirmations: 3, ...answers.shift() })));
  assert.equal(await fetchMined('https://explorer.example', 'ab'), null);
  assert.equal(await fetchMined('https://explorer.example', 'ab'), null);
  assert.deepEqual(await fetchMined('https://explorer.example', 'ab'), { height: 5, confirmations: 3 });
});
