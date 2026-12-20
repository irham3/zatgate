# Zatgate

Zatgate lets any BNB Chain contract take payment in shielded ZEC: the buyer needs only a Zcash wallet, and the contract acts when the merchant's view-only key sees the payment.

The demo sells event passes (ERC-721) on BSC testnet for TAZ (testnet ZEC). The buyer never connects an EVM wallet and needs no BNB.

Live page: https://zatgate.vercel.app (ordering stays off until the pass contract is deployed on BSC testnet).

> Status: contracts, watcher and checkout page are built and tested locally. The live Zcash testnet run has not been done yet, so there are no transaction hashes here. See `docs/RUNBOOK.md`.

## How it works

1. The checkout page writes a memo: `zg1:<itemId>:<BSC recipient>:<random nonce>`.
2. The buyer sends the price, shielded, with that memo (Noir Wallet through `@rhea-finance/zcash-wallet-adapter`, or any Zcash testnet wallet).
3. The merchant's watcher decrypts incoming notes with a unified full viewing key. It can see payments and cannot spend them.
4. If the amount covers the on-chain price, the watcher calls `settle`. The merchant pays the gas.
5. The contract marks the payment as used and runs your hook. Here it mints the pass.

## Add it to your contract

```solidity
import {ZecPayable} from "./ZecPayable.sol";

contract MyShop is ZecPayable {
    constructor(address attester_) ZecPayable(attester_) {}

    function _onZecPaid(address recipient, uint32 itemId, bytes32 orderRef) internal override {
        // unlock, mint, credit
    }
}
```

Then call `setPrice(itemId, zatoshi)` and run the watcher with your viewing key.

## Run it

Needs Node 22.18+ and [Foundry](https://getfoundry.sh).

```bash
npm install
```

```bash
git clone --depth 1 https://github.com/foundry-rs/forge-std contracts/lib/forge-std
```

```bash
git clone --depth 1 --branch v5.4.0 https://github.com/OpenZeppelin/openzeppelin-contracts contracts/lib/openzeppelin-contracts
```

```bash
npm test
```

```bash
npm run build
```

Deploying and the testnet run are in [docs/RUNBOOK.md](docs/RUNBOOK.md).

## What is public

| | Zcash | BNB Chain |
|---|---|---|
| Who paid | hidden | not recorded |
| Amount | hidden | not recorded (the item price is public) |
| Memo | readable only by sender and merchant | only its hash |
| Who receives the pass | hidden | public |

## Trust and limits

- The watcher is trusted to report payments truthfully. The contract cannot verify a shielded Zcash payment itself. A dishonest merchant could mint without being paid, or take payment and not mint. The buyer already trusts the merchant to deliver, as at any checkout.
- A contract-side proof would remove this trust. [Skyhook](https://forum.zcashcommunity.com/t/we-just-did-a-fully-trustless-shielded-zec-to-evm-atomic-swap-with-no-new-signing-primitives-and-yes-it-is-programmable/57827) shows one research direction. Zatgate does not implement it.
- Underpayments are not minted and are not refunded automatically.
- Someone watching both chains can correlate timing: a shielded transaction shortly before a mint.
- Testnet only. The page refuses mainnet Zcash addresses.
- `npm audit` reports advisories in dependencies pulled in by the wallet adapter (its swap and lending SDKs). Zatgate imports only the wallet entry point.
- Unaudited.

## Layout

| Path | What |
|---|---|
| `contracts/` | `ZecPayable`, `ShieldedPass`, tests, deploy script |
| `watcher/` | scans with the viewing key, settles on BSC |
| `web/` | static checkout page |
| `shared/` | memo format, ABI, chain |

MIT licence.
