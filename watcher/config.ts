import { isAddress, isHex, type Address, type Hex } from 'viem';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Copy .env.example to .env and fill it in.`);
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

function height(name: string): number {
  const value = Number(required(name));
  if (!Number.isInteger(value) || value <= 0) throw new Error(`${name} must be a block height`);
  return value;
}

export function loadConfig() {
  return {
    viewingKey: required('ZEC_UFVK'),
    startHeight: height('ZEC_START_HEIGHT'),
    grpcUrl: process.env.ZEC_GRPC_URL ?? 'https://testnet.zec.rocks:443',
    contract: address('PASS_ADDRESS'),
    attesterKey: privateKey('ATTESTER_PRIVATE_KEY'),
    rpcUrl: process.env.BSC_RPC_URL ?? 'https://data-seed-prebsc-1-s1.bnbchain.org:8545',
    confirmations: Number(process.env.ZEC_CONFIRMATIONS ?? 1),
    pollMs: Number(process.env.POLL_SECONDS ?? 30) * 1000,
  };
}
