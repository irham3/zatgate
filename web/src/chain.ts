import { createPublicClient, http, type Address, type Hex } from 'viem';
import { bscTestnet } from '../../shared/chain.ts';
import { passAbi } from '../../shared/abi.ts';
import { ITEMS, type Config, type Item } from './config.ts';

export interface StoredPass {
  token: bigint;
  owner: Address;
  block: bigint;
}

export function passReader({ pass, rpcUrl }: Pick<Config, 'pass' | 'rpcUrl'>) {
  const client = createPublicClient({ chain: bscTestnet, transport: http(rpcUrl) });
  const contract = { address: pass, abi: passAbi } as const;
  const tokenOfOrder = (ref: Hex): Promise<bigint> => client.readContract({ ...contract, functionName: 'passOfOrder', args: [ref] });
  return {
    prices: (): Promise<{ item: Item; zat: bigint }[]> =>
      Promise.all(ITEMS.map(async (item) => ({ item, zat: await client.readContract({ ...contract, functionName: 'priceZat', args: [item.id] }) }))),
    tokenOfOrder,
    /** The pass an order paid for and who holds it now, or null when nothing was minted. */
    async storedPass(ref: Hex): Promise<StoredPass | null> {
      const [token, block] = await Promise.all([tokenOfOrder(ref), client.getBlockNumber()]);
      if (token === 0n) return null;
      return { token, block, owner: await client.readContract({ ...contract, functionName: 'ownerOf', args: [token] }) };
    },
  };
}
