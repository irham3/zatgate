import type { ShieldedTransaction } from '@ledgerhq/zcash-utils';
import { orderRef, parseMemo, paymentId, type Order } from '../shared/memo.ts';
import type { Hex } from 'viem';

/** What one shielded output paid the merchant. */
export interface Note {
  memo: string;
  zat: bigint;
}

export interface Payment extends Order {
  txid: string;
  paidZat: bigint;
  paymentId: Hex;
  orderRef: Hex;
}

/** Change and our own sends are not income. */
export const incomingNotes = (tx: ShieldedTransaction): Note[] =>
  [...tx.orchardNotes, ...tx.ironwoodNotes, ...tx.saplingNotes]
    .filter((note) => note.transferType === 'incoming')
    .map((note) => ({ memo: note.memo, zat: BigInt(note.amount) }));

/** Orders paid by one decrypted transaction. Price is checked by the caller. */
export function paymentsIn(txid: string, notes: Note[]): Payment[] {
  const byMemo = new Map<string, bigint>();
  for (const { memo: padded, zat } of notes) {
    const memo = padded.replace(/\0+$/, '');
    byMemo.set(memo, (byMemo.get(memo) ?? 0n) + zat);
  }
  return [...byMemo].flatMap(([memo, paidZat]) => {
    const order = parseMemo(memo);
    if (!order) return [];
    return [{ ...order, txid, paidZat, paymentId: paymentId(txid, memo), orderRef: orderRef(memo) }];
  });
}
