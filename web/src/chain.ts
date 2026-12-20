import { createPublicClient, http, type Hex } from 'viem';
import { bscTestnet } from '../../shared/chain.ts';
import { passAbi } from '../../shared/abi.ts';
import { ITEMS, type Config, type Item } from './config.ts';

export function passReader({ pass, rpcUrl }: Config) {
  const client = createPublicClient({ chain: bscTestnet, transport: http(rpcUrl) });
  const contract = { address: pass, abi: passAbi } as const;
  return {
    prices: (): Promise<{ item: Item; zat: bigint }[]> =>
      Promise.all(ITEMS.map(async (item) => ({ item, zat: await client.readContract({ ...contract, functionName: 'priceZat', args: [item.id] }) }))),
    tokenOfOrder: (ref: Hex): Promise<bigint> => client.readContract({ ...contract, functionName: 'passOfOrder', args: [ref] }),
  };
}
