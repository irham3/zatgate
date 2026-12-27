import { existsSync, writeFileSync } from 'node:fs';
import { getChainTip } from '@ledgerhq/zcash-utils';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { COMMAND } from './name.ts';

const settings = (key: string, height: number): string => `# Settings of the Zatgate watcher. Keep this file secret and out of Git.
# The merchant's Zcash testnet viewing key. It starts with uviewtest1 and cannot spend.
ZEC_UFVK=
# The contract that inherits ZecPayable.
PASS_ADDRESS=
# The watcher's own testnet key. It pays the gas of settle().
ATTESTER_PRIVATE_KEY=${key}
# Payments in older blocks are ignored.
ZEC_START_HEIGHT=${height}
# Optional
# ZEC_GRPC_URL=https://testnet.zec.rocks:443
# BSC_RPC_URL=https://data-seed-prebsc-1-s1.bnbchain.org:8545
# ZEC_CONFIRMATIONS=1
# POLL_SECONDS=30
`;

/** Writes .env with a new watcher key. Only the address is printed. */
export async function init(): Promise<void> {
  if (existsSync('.env')) throw new Error('This folder already has a .env file, and it was not changed.');
  const height = await getChainTip(process.env.ZEC_GRPC_URL ?? 'https://testnet.zec.rocks:443');
  const key = generatePrivateKey();
  writeFileSync('.env', settings(key, height), { mode: 0o600, flag: 'wx' });
  console.log(`Wrote .env with a new watcher key. Keep the file out of Git.

Watcher address: ${privateKeyToAccount(key).address}

1. Deploy your contract with this address as its attester, the only address that may settle.
2. Set a price with setPrice(item, zatoshi). An item without a price is not for sale.
3. Send the watcher address a little tBNB for gas.
4. Fill in ZEC_UFVK and PASS_ADDRESS in .env.
5. Run: ${COMMAND} watch`);
}
