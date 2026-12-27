import { randomBytes } from 'node:crypto';
import { readRecipient } from '../shared/address.ts';
import { buildMemo } from '../shared/memo.ts';
import { COMMAND } from './name.ts';

const MAX_ITEM = 0xffff_ffff;

/** Prints the memo of a new order. Only the memo goes to stdout, so a script can read it. */
export function order(item = '', address = ''): Promise<void> {
  const itemId = Number(item);
  if (!/^\d+$/.test(item) || itemId > MAX_ITEM) throw new Error(`Usage: ${COMMAND} order <item number> <BNB Chain address that receives it>`);
  const recipient = readRecipient(address);
  if ('problem' in recipient) throw new Error(recipient.problem);
  console.log(buildMemo({ itemId, recipient: recipient.owner, nonce: randomBytes(8).toString('hex') }));
  console.error("Pay the item's price to the merchant's Zcash address, shielded, with this line as the memo.");
  return Promise.resolve();
}
