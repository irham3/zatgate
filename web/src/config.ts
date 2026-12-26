import { isAddress, type Address } from 'viem';

/** `plannedZat` mirrors contracts/script/Deploy.s.sol and is shown only in preview mode. */
export const ITEMS = [
  { id: 1, name: 'Day pass', plannedZat: 100_000n },
  { id: 2, name: 'Full event pass', plannedZat: 300_000n },
] as const;

export type Item = (typeof ITEMS)[number];

export const BSC_RPC = 'https://data-seed-prebsc-1-s1.bnbchain.org:8545';

export interface Config {
  pass: Address;
  merchant: string;
  rpcUrl: string;
}

export function loadConfig(env: ImportMetaEnv = import.meta.env): Config | null {
  const pass: unknown = env.VITE_PASS_ADDRESS;
  const merchant: unknown = env.VITE_MERCHANT_ADDRESS;
  if (typeof pass !== 'string' || !isAddress(pass)) return null;
  // Mainnet addresses start with u1. Refuse them so a demo can never move real ZEC.
  if (typeof merchant !== 'string' || !merchant.startsWith('utest1')) return null;
  const rpc: unknown = env.VITE_BSC_RPC_URL;
  return { pass, merchant, rpcUrl: typeof rpc === 'string' && rpc ? rpc : BSC_RPC };
}
