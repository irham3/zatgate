import type { PaymentRequest } from '../../shared/uri.ts';

/** The buyer can fix this one by installing the wallet. */
export class NoWallet extends Error {}

export async function payWithNoir(request: PaymentRequest): Promise<string> {
  // Loaded on demand: most visitors never press the wallet button.
  const { NoirZcashWalletAdapter } = await import('@rhea-finance/zcash-wallet-adapter');
  const noir = new NoirZcashWalletAdapter({ network: 'testnet' });
  if (!(await noir.detect())) throw new NoWallet('Noir Wallet is not in this browser. Add it, or pay from another wallet.');
  await noir.connect();
  if (!noir.shieldedAddress?.startsWith('utest1')) {
    throw new Error('Noir Wallet is on mainnet. Switch to Testnet Mode in Developer Settings, then try again.');
  }
  return noir.signAndSendTransaction({ ...request, fundingSource: 'shielded' });
}
