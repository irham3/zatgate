// Read only. Checks that the contract on BSC testnet recorded our Zcash testnet payment once.
// The memo is private in normal use. This order was a test, so it is published here to let
// anyone recompute both hashes. That the memo sits inside the Zcash transaction can only be
// checked with the buyer's or the merchant's key.
import assert from 'node:assert/strict';
import { createPublicClient, http, parseAbi } from 'viem';
import { bscTestnet } from 'viem/chains';
import { orderRef, parseMemo, paymentId } from '../shared/memo.ts';

const zcashTx = 'bf3c36b53a1ca5e6606344e22180d25c2310107f55a04248fface2ed8d51a805';
const bscTx = '0xfec694f8c24ae530c2c2b3f75503043b8fb252bc9fc516a564f6997ad26aaed8';
const memo = 'zg1:1:0x90C1AC6088947e360678d974c5e8e9e88Da33FcB:1d3d39ed80eb8310';
const address = '0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C';
const abi = parseAbi([
  'function settled(bytes32 paymentId) view returns (bool)',
  'function passOfOrder(bytes32 orderRef) view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
]);

const order = parseMemo(memo);
assert(order);
const client = createPublicClient({ chain: bscTestnet, transport: http(process.env.BSC_RPC_URL ?? 'https://data-seed-prebsc-1-s1.bnbchain.org:8545') });
const receipt = await client.getTransactionReceipt({ hash: bscTx });
const token = await client.readContract({ address, abi, functionName: 'passOfOrder', args: [orderRef(memo)] });

assert.equal(receipt.status, 'success');
assert.equal(await client.readContract({ address, abi, functionName: 'settled', args: [paymentId(zcashTx, memo)] }), true);
assert.equal(await client.readContract({ address, abi, functionName: 'ownerOf', args: [token] }), order.recipient);
console.log(`ok: Zcash payment ${zcashTx} is settled, and pass ${token} belongs to ${order.recipient}`);
