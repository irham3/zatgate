import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ShieldedNote, ShieldedTransaction } from '@ledgerhq/zcash-utils';
import { buildMemo, parseMemo } from '../shared/memo.ts';
import { incomingNotes, paymentsIn } from '../watcher/payments.ts';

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
