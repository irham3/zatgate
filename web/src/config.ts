/** `plannedZat` mirrors contracts/script/Deploy.s.sol. The checkout reads the live prices when it can take payments. */
export const ITEMS = [
  { id: 1, name: 'Day pass', plannedZat: 100_000n },
  { id: 2, name: 'Full event pass', plannedZat: 300_000n },
] as const;

export type Item = (typeof ITEMS)[number];

export const BSC_RPC = 'https://data-seed-prebsc-1-s1.bnbchain.org:8545';
