import { defineChain, type Chain } from 'viem';

// Defined here: importing the `viem/chains` barrel pulls Node-only modules into the web build.
export const bscTestnet: Chain = defineChain({
  id: 97,
  name: 'BNB Smart Chain Testnet',
  nativeCurrency: { name: 'Test BNB', symbol: 'tBNB', decimals: 18 },
  rpcUrls: { default: { http: ['https://data-seed-prebsc-1-s1.bnbchain.org:8545'] } },
  testnet: true,
});
