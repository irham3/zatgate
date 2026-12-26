import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  encodeFunctionData,
  fallback,
  http,
  keccak256,
  TransactionNotFoundError,
  TransactionReceiptNotFoundError,
  type Address,
  type Hex,
  type TransactionReceipt,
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

/** Remembers which transaction was sent for a payment, so a retry never pays gas for it twice. */
export interface Journal {
  get: (paymentId: Hex) => Promise<Hex | undefined>;
  /** Called before the transaction is sent. When it fails, nothing is sent. */
  set: (paymentId: Hex, bscTx: Hex) => Promise<void>;
}

export interface SettlerOptions {
  rpcUrls: string[];
  contract: Address;
  attesterKey: Hex;
  /** Kept in memory when left out. */
  journal?: Journal;
}

// Bounds what a recipient contract's receive hook can cost the merchant.
const SETTLE_GAS_LIMIT = 300_000n;

function memoryJournal(): Journal {
  const sent = new Map<Hex, Hex>();
  return {
    get: (paymentId) => Promise.resolve(sent.get(paymentId)),
    set: (paymentId, bscTx) => {
      sent.set(paymentId, bscTx);
      return Promise.resolve();
    },
  };
}

function revertOf(error: unknown): ContractFunctionRevertedError | null {
  const revert = error instanceof BaseError ? error.walk((cause) => cause instanceof ContractFunctionRevertedError) : null;
  return revert instanceof ContractFunctionRevertedError ? revert : null;
}

/** Turns payments into `settle` calls. It throws only when a later try can succeed. */
export function createSettler({ rpcUrls, contract, attesterKey, journal = memoryJournal() }: SettlerOptions) {
  const account = privateKeyToAccount(attesterKey);
  const transport = fallback(rpcUrls.map((url) => http(url)));
  const reader = createPublicClient({ chain: bscTestnet, transport });
  const writer = createWalletClient({ account, chain: bscTestnet, transport });
  const pass = { address: contract, abi: passAbi } as const;

  const isSettled = (paymentId: Hex): Promise<boolean> => reader.readContract({ ...pass, functionName: 'settled', args: [paymentId] });
  const attester = (): Promise<Address> => reader.readContract({ ...pass, functionName: 'attester' });

  async function outcomeOf({ status, transactionHash }: TransactionReceipt, paymentId: Hex): Promise<Outcome> {
    if (status === 'success') return { state: 'settled', bscTx: transactionHash };
    if (await isSettled(paymentId)) return { state: 'known' };
    // A recipient hook can pass simulation and still revert when mined.
    return { state: 'rejected', reason: `settle reverted in ${transactionHash}` };
  }

  /** What became of a transaction sent earlier, or null when the chain has lost it. */
  async function resume(bscTx: Hex, paymentId: Hex): Promise<Outcome | null> {
    try {
      return await outcomeOf(await reader.getTransactionReceipt({ hash: bscTx }), paymentId);
    } catch (error) {
      if (!(error instanceof TransactionReceiptNotFoundError)) throw error;
    }
    try {
      await reader.getTransaction({ hash: bscTx });
    } catch (error) {
      if (error instanceof TransactionNotFoundError) return null;
      throw error;
    }
    throw new Error(`${bscTx} is not mined yet`);
  }

  return {
    address: account.address,
    balance: () => reader.getBalance({ address: account.address }),
    attester,

    async settle({ paymentId, itemId, recipient, orderRef, paidZat }: Payment): Promise<Outcome> {
      if (await isSettled(paymentId)) return { state: 'known' };
      const sent = await journal.get(paymentId);
      const earlier = sent && (await resume(sent, paymentId));
      if (earlier) return earlier;
      const price = await reader.readContract({ ...pass, functionName: 'priceZat', args: [itemId] });
      if (price === 0n) return { state: 'rejected', reason: `item ${itemId} is not for sale` };
      if (paidZat < price) return { state: 'short', price };
      const call = { abi: passAbi, functionName: 'settle', args: [recipient, itemId, paymentId, orderRef] } as const;
      try {
        await reader.simulateContract({ ...call, address: contract, account, gas: SETTLE_GAS_LIMIT });
      } catch (error) {
        const revert = revertOf(error);
        if (!revert) throw error;
        // The recipient's hook can revert with any error it likes, so the contract is asked, not the revert.
        if (await isSettled(paymentId)) return { state: 'known' };
        // A rotated attester key is our fault, not the order's: keep the payment for a retry.
        if ((await attester()) !== account.address) throw error;
        // This order can never settle, for example a recipient contract that rejects NFTs.
        return { state: 'rejected', reason: revert.shortMessage };
      }
      const request = await writer.prepareTransactionRequest({ to: contract, data: encodeFunctionData(call), gas: SETTLE_GAS_LIMIT });
      const serializedTransaction = await writer.signTransaction(request);
      // Signed first: the hash is on record even when the answer to sending it gets lost.
      await journal.set(paymentId, keccak256(serializedTransaction));
      const hash = await writer.sendRawTransaction({ serializedTransaction });
      return outcomeOf(await reader.waitForTransactionReceipt({ hash }), paymentId);
    },
  };
}
