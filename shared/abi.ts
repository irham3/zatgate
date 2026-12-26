import { parseAbi } from 'viem';

export const passAbi = parseAbi([
  'function attester() view returns (address)',
  'function priceZat(uint32 itemId) view returns (uint64)',
  'function settled(bytes32 paymentId) view returns (bool)',
  'function passOfOrder(bytes32 orderRef) view returns (uint256)',
  'function ownerOf(uint256 tokenId) view returns (address)',
  'function settle(address recipient, uint32 itemId, bytes32 paymentId, bytes32 orderRef)',
  'error NotAttester()',
  'error NotForSale(uint32 itemId)',
  'error AlreadySettled(bytes32 paymentId)',
]);
