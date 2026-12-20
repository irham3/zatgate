import { getAddress, isAddress, keccak256, toBytes, type Address, type Hex } from 'viem';

export interface Order {
  itemId: number;
  recipient: Address;
  /** 16 hex characters. Makes the order reference unguessable. */
  nonce: string;
}

const MEMO = /^zg1:([1-9]\d{0,8}):(0x[0-9a-fA-F]{40}):([0-9a-f]{16})$/;

export function buildMemo({ itemId, recipient, nonce }: Order): string {
  return `zg1:${itemId}:${getAddress(recipient)}:${nonce}`;
}

/** The memo is untrusted input: anyone who knows the merchant address can write one. */
export function parseMemo(memo: string): Order | null {
  const match = MEMO.exec(memo);
  if (!match) return null;
  const [, itemId, recipient, nonce] = match;
  if (!itemId || !recipient || !nonce || !isAddress(recipient)) return null;
  return { itemId: Number(itemId), recipient: getAddress(recipient), nonce };
}

export const orderRef = (memo: string): Hex => keccak256(toBytes(memo));

export const paymentId = (txid: string, memo: string): Hex => keccak256(toBytes(`${txid}\n${memo}`));
