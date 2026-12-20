<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
  <img alt="Zatgate" src="docs/brand/logo-light.svg" height="56">
</picture>

Zatgate lets a BNB Chain contract take payment in shielded ZEC: the buyer needs only a Zcash wallet, and the contract acts when the merchant's view-only key sees the payment.

## The problem

Buying something on BNB Chain ties the purchase to your wallet, and through it to your balance and history. People who hold shielded ZEC can't spend it in a BSC app without bridging or selling it first.

![The checkout page, with the ticket shown as anyone on BSC would see it](docs/screenshot-desktop.png)

## Try it

Open https://zatgate.vercel.app, press "New" next to the address field, then "Preview the order". Switch the ticket between You, The merchant and Anyone on BSC to see who can read each line.

The page is in preview mode. The pass contract is not deployed on BSC testnet yet, so nothing can be paid there.

## How it works

```mermaid
sequenceDiagram
  participant B as Buyer (Zcash wallet)
  participant Z as Zcash testnet
  participant W as Merchant watcher
  participant C as Contract on BSC testnet
  B->>Z: shielded payment, order in the memo
  W->>Z: decrypt incoming notes (viewing key)
  W->>C: settle(recipient, item, payment id, memo hash)
  C->>C: mark the payment used, mint the pass
```

The memo is `zg1:<itemId>:<BSC recipient>:<random number>`. The watcher holds a unified full viewing key, which can read incoming payments and cannot spend them. It checks the amount against the price on the contract before it calls `settle`, and the merchant pays the gas.

To accept ZEC in your own contract, inherit `ZecPayable` and fill in one hook:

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

## Privacy and trust limits

| | Zcash | BNB Chain |
|---|---|---|
| Who paid | hidden, also from the merchant | not recorded |
| Amount | hidden from everyone but the merchant | not recorded (the list price is public) |
| Memo | read by the sender and the merchant | only its hash |
| Who receives the pass | hidden | public |

- The contract cannot verify a shielded payment itself, so it trusts the merchant's watcher. A dishonest merchant could mint without being paid, or be paid and not mint. A buyer at any checkout already trusts the merchant to deliver.
- A proof checked by the contract would remove that trust. [Skyhook](https://forum.zcashcommunity.com/t/we-just-did-a-fully-trustless-shielded-zec-to-evm-atomic-swap-with-no-new-signing-primitives-and-yes-it-is-programmable/57827) shows one research direction. Zatgate does not implement it.
- Someone watching both chains can link a mint to a shielded transaction by its timing.
- Underpayments are not minted and are not refunded automatically.
- Testnet only and unaudited. The page refuses mainnet Zcash addresses.
- `npm audit` reports advisories in dependencies of the wallet adapter (its swap and lending SDKs). Zatgate imports only the wallet entry point.

## What is real and what is simulated

| Part | State |
|---|---|
| Contracts | Written, with 4 Foundry tests. Not deployed on BSC testnet. |
| Watcher | Written. Memo and amount handling is tested. It has not yet decrypted a live Zcash payment. |
| Noir Wallet payment | Wired through `@rhea-finance/zcash-wallet-adapter`. Not yet tried against the extension. |
| Live page | Preview mode: real memo and hash, computed in your browser. Planned prices. Nothing is sent. |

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
npm run dev
```

To run it on testnet, use two fresh testnet keys. The deployer becomes the permanent `merchant`, who sets prices and can replace the watcher's key, so keep it off the server. The second key is the watcher's (`ATTESTER_ADDRESS`), which only settles and pays gas.

```bash
cast wallet import merchant --interactive
```

```bash
ATTESTER_ADDRESS=0xWatcherAddress forge script script/Deploy.s.sol --root contracts --rpc-url https://data-seed-prebsc-1-s1.bnbchain.org:8545 --account merchant --broadcast
```

Copy `.env.example` to `.env`, fill it in, then start the watcher:

```bash
npm run watch
```

## Addresses and transaction hashes

None yet. They will be listed here after the testnet run.

## Layout

| Path | What |
|---|---|
| `contracts/` | `ZecPayable`, `ShieldedPass`, tests, deploy script |
| `watcher/` | reads payments with the viewing key, settles on BSC |
| `web/` | static checkout page |
| `shared/` | memo format, ABI, chain |

MIT licence.
