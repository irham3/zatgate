import { getAddress, isAddress, zeroAddress, type Address } from 'viem';

/** Reads the address a buyer typed. A pass sent to a wrong one is lost, so each mistake gets its own sentence. */
export function readRecipient(text: string): { owner: Address } | { problem: string } {
  const value = text.trim();
  if (!isAddress(value, { strict: false })) return { problem: 'That is not a BNB Chain address. It starts with 0x and has 42 characters.' };
  if (!isAddress(value)) return { problem: 'One character of that address is wrong. Copy it again from your wallet.' };
  if (value === zeroAddress) return { problem: 'That is the zero address, which nobody controls. Use one of your own.' };
  return { owner: getAddress(value) };
}
