import { isTxid } from '../../shared/till.ts';
import type { PaymentRequest } from '../../shared/uri.ts';

/** A problem in words the buyer can act on. */
export class WalletProblem extends Error {}
/** The buyer can fix this one by installing the wallet. */
export class NoWallet extends WalletProblem {}

export async function payWithNoir(request: PaymentRequest): Promise<string> {
  // Loaded on demand: most visitors never press the wallet button.
  const { NoirZcashWalletAdapter } = await import('@rhea-finance/zcash-wallet-adapter');
  const noir = new NoirZcashWalletAdapter({ network: 'testnet' });
  if (!(await noir.detect())) throw new NoWallet('Noir Wallet is not in this browser. Add it, or pay from another wallet.');
  await noir.connect();
  if (!noir.shieldedAddress?.startsWith('utest1')) {
    throw new WalletProblem('Noir Wallet is on mainnet. Switch to Testnet Mode in Developer Settings, then try again.');
  }
  const answer: unknown = await noir.signAndSendTransaction({ ...request, fundingSource: 'shielded' });
  const txid = typeof answer === 'string' ? answer.toLowerCase() : null;
  // The money may be gone already, so the buyer must not simply press the button again.
  if (!isTxid(txid)) throw new WalletProblem('Noir Wallet gave no transaction id. If its activity shows the payment, paste the id from there and do not pay again.');
  return txid;
}
