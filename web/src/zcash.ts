import { NoirZcashWalletAdapter } from '@rhea-finance/zcash-wallet-adapter';

export interface PaymentRequest {
  to: string;
  amount: string;
  memo: string;
}

/** ZIP-321 URI. The memo is base64url without padding. */
export function paymentUri({ to, amount, memo }: PaymentRequest): string {
  const encoded = btoa(memo).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
  return `zcash:${to}?amount=${amount}&memo=${encoded}`;
}

export async function payWithNoir(request: PaymentRequest): Promise<string> {
  const noir = new NoirZcashWalletAdapter({ network: 'testnet' });
  if (!(await noir.detect())) throw new Error('Noir Wallet was not found in this browser. Install it, or pay from another wallet below.');
  await noir.connect();
  if (!noir.shieldedAddress?.startsWith('utest1')) {
    throw new Error('Noir Wallet is on mainnet. Switch to Testnet Mode in Developer Settings, then try again.');
  }
  return noir.signAndSendTransaction({ ...request, fundingSource: 'shielded' });
}
