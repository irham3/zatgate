import type { ShieldedTransaction } from '@ledgerhq/zcash-utils';
import { orderRef, parseMemo, paymentId, type Order } from '../shared/memo.ts';
import type { Hex } from 'viem';

export interface Payment extends Order {
  txid: string;
  paidZat: bigint;
  paymentId: Hex;
  orderRef: Hex;
}

/** Orders paid by one decrypted transaction. Price is checked by the caller. */
export function paymentsIn(tx: ShieldedTransaction): Payment[] {
  const byMemo = new Map<string, bigint>();
  for (const note of [...tx.orchardNotes, ...tx.ironwoodNotes, ...tx.saplingNotes]) {
    // Change and our own sends are not income.
    if (note.transferType !== 'incoming') continue;
    const memo = note.memo.replace(/\0+$/, '');
    byMemo.set(memo, (byMemo.get(memo) ?? 0n) + BigInt(note.amount));
  }
  return [...byMemo].flatMap(([memo, paidZat]) => {
    const order = parseMemo(memo);
    if (!order) return [];
    return [{ ...order, txid: tx.txid, paidZat, paymentId: paymentId(tx.txid, memo), orderRef: orderRef(memo) }];
  });
}
