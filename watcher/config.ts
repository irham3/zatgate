import { orchardAddressFromUfvk } from '@ledgerhq/zcash-utils';
import { isAddress, isHex, type Address, type Hex } from 'viem';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is empty. Fill it in in the .env file, which the init command writes.`);
  return value;
}

function address(name: string): Address {
  const value = required(name);
  if (!isAddress(value)) throw new Error(`${name} is not an EVM address`);
  return value;
}

function privateKey(name: string): Hex {
  const value = required(name);
  if (!isHex(value) || value.length !== 66) throw new Error(`${name} must be a 0x-prefixed 32-byte key`);
  return value;
}

/** A typo such as `abc` or `0` would otherwise stop the scan silently or spin the loop. */
function positive(name: string, fallback?: number): number {
  const value = Number(process.env[name] || fallback || required(name));
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a whole number above zero`);
  return value;
}

function viewingKey(name: string): string {
  const value = required(name);
  if (!value.startsWith('uviewtest1')) throw new Error(`${name} must be a Zcash testnet viewing key. It starts with uviewtest1`);
  // The library reads a mistyped key as a chain without payments, so the mistake has to surface here.
  try {
    orchardAddressFromUfvk(value);
  } catch {
    throw new Error(`${name} is not a whole viewing key. A character is missing or wrong, so copy it again from the wallet`);
  }
  return value;
}

export function loadConfig() {
  return {
    viewingKey: viewingKey('ZEC_UFVK'),
    startHeight: positive('ZEC_START_HEIGHT'),
    grpcUrl: process.env.ZEC_GRPC_URL ?? 'https://testnet.zec.rocks:443',
    contract: address('PASS_ADDRESS'),
    attesterKey: privateKey('ATTESTER_PRIVATE_KEY'),
    rpcUrl: process.env.BSC_RPC_URL ?? 'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
    confirmations: positive('ZEC_CONFIRMATIONS', 1),
    pollMs: positive('POLL_SECONDS', 30) * 1000,
  };
}
