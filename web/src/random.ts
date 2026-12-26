import { getAddress, toHex, type Address, type Hex } from 'viem';

export const randomHex = (bytes: number): Hex => toHex(crypto.getRandomValues(new Uint8Array(bytes)));

/** The random part of a memo: 8 bytes, without the 0x. */
export const randomNonce = (): string => randomHex(8).slice(2);

/** Nobody holds a key for this address, so it is only good for examples. */
export const randomAddress = (): Address => getAddress(randomHex(20));
