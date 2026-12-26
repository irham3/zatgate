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
