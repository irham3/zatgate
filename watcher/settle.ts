import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  fallback,
  http,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { passAbi } from '../shared/abi.ts';
import { bscTestnet } from '../shared/chain.ts';
import type { Payment } from './payments.ts';

export type Outcome =
  | { state: 'settled'; bscTx: Hex }
  | { state: 'known' }
  | { state: 'short'; price: bigint }
  | { state: 'rejected'; reason: string };

export interface SettlerOptions {
  rpcUrls: string[];
  contract: Address;
  attesterKey: Hex;
}

// Bounds what a recipient contract's receive hook can cost the merchant.
const SETTLE_GAS_LIMIT = 300_000n;

function revertOf(error: unknown): ContractFunctionRevertedError | null {
  const revert = error instanceof BaseError ? error.walk((cause) => cause instanceof ContractFunctionRevertedError) : null;
  return revert instanceof ContractFunctionRevertedError ? revert : null;
}

/** Turns payments into `settle` calls. It throws only when a later try can succeed. */
export function createSettler({ rpcUrls, contract, attesterKey }: SettlerOptions) {
  const account = privateKeyToAccount(attesterKey);
  const transport = fallback(rpcUrls.map((url) => http(url)));
  const reader = createPublicClient({ chain: bscTestnet, transport });
  const writer = createWalletClient({ account, chain: bscTestnet, transport });
  const pass = { address: contract, abi: passAbi } as const;

  return {
    address: account.address,
    balance: () => reader.getBalance({ address: account.address }),
    attester: () => reader.readContract({ ...pass, functionName: 'attester' }),

    async settle(payment: Payment): Promise<Outcome> {
      if (await reader.readContract({ ...pass, functionName: 'settled', args: [payment.paymentId] })) return { state: 'known' };
      const price = await reader.readContract({ ...pass, functionName: 'priceZat', args: [payment.itemId] });
      if (price === 0n) return { state: 'rejected', reason: `item ${payment.itemId} is not for sale` };
      if (payment.paidZat < price) return { state: 'short', price };
      let request;
      try {
        ({ request } = await reader.simulateContract({
          ...pass,
          account,
          functionName: 'settle',
          args: [payment.recipient, payment.itemId, payment.paymentId, payment.orderRef],
          gas: SETTLE_GAS_LIMIT,
        }));
      } catch (error) {
        const revert = revertOf(error);
        // A rotated attester key is our fault, not the order's: keep the payment for a retry.
        if (!revert || revert.data?.errorName === 'NotAttester') throw error;
        // This order can never settle, for example a recipient contract that rejects NFTs.
        return { state: 'rejected', reason: revert.shortMessage };
      }
      const bscTx = await writer.writeContract(request);
      const receipt = await reader.waitForTransactionReceipt({ hash: bscTx });
      // A recipient hook can pass simulation and still revert when mined. The caller must not pay gas for it twice.
      if (receipt.status !== 'success') return { state: 'rejected', reason: `settle reverted in ${bscTx}` };
      return { state: 'settled', bscTx };
    },
  };
}
