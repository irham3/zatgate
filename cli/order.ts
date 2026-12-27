import { randomBytes } from 'node:crypto';
import { readRecipient } from '../shared/address.ts';
import { buildMemo, parseMemo } from '../shared/memo.ts';
import { COMMAND } from './name.ts';

/** Prints the memo of a new order. Only the memo goes to stdout, so a script can read it. */
export function order(item = '', address = ''): Promise<void> {
  if (!/^\d+$/.test(item)) throw new Error(`Usage: ${COMMAND} order <item number> <BNB Chain address that receives it>`);
  const recipient = readRecipient(address);
  if ('problem' in recipient) throw new Error(recipient.problem);
  const memo = buildMemo({ itemId: Number(item), recipient: recipient.owner, nonce: randomBytes(8).toString('hex') });
  // The watcher ignores a memo it cannot read, and the payment with it.
  if (!parseMemo(memo)) throw new Error('The item number must be between 1 and 999999999.');
  console.log(memo);
  console.error(`Pay the price of item ${item} to the merchant's Zcash address, shielded, with this line as the memo.
Make sure the item has a price on the contract first. A payment for one without a price is not refunded.`);
  return Promise.resolve();
}
