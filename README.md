<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
  <img alt="Zatgate" src="docs/brand/logo-light.svg" height="56">
</picture>

[![CI](https://github.com/irham3/zatgate/actions/workflows/ci.yml/badge.svg)](https://github.com/irham3/zatgate/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/irham3/zatgate)](LICENSE)

Zatgate lets a BNB Chain contract take payment in shielded ZEC: the buyer needs only a Zcash wallet, and the contract acts when the merchant's view-only key sees the payment.

<p>
  <a href="https://www.bnbchain.org/"><picture><source media="(prefers-color-scheme: dark)" srcset="web/public/brand/partners/bnb-chain-symbol.svg"><img alt="" src="web/public/brand/partners/bnb-chain-symbol-black.svg" height="22"></picture> Built on BNB Chain</a> &nbsp;·&nbsp;
  <a href="https://z.cash/"><img alt="" src="web/public/brand/partners/zcash-logo.svg" height="22"> Takes payment in Zcash</a> &nbsp;·&nbsp;
  <a href="https://docs.zknoir.com/"><img alt="" src="web/public/brand/partners/noir-wallet-icon.png" height="22"> Uses the Noir Wallet adapter</a>
</p>

[Live page](https://zatgate.pages.dev) (preview mode) · Demo video: recorded, not uploaded yet · [Threat model](THREAT-MODEL.md) · [Security](SECURITY.md)

![The landing page. A checkout form on the left, a canal lock in the middle where a crane has lifted the ZEC off a boat, and the contract on the right with the minted pass](docs/hero.png)

There is no swap and no bridge. The order travels inside the encrypted Zcash memo, and the merchant is paid in ZEC.

## The problem

Buying something on BNB Chain ties the purchase to your wallet, and through it to your balance and history. People who hold shielded ZEC can't spend it in a BSC app without bridging or selling it first.

## The live testnet run

On 26 December 2026 one shielded payment on Zcash testnet became one pass on BSC testnet.

| Step | On chain |
|---|---|
| Shielded payment of 0.001 TAZ, order in the memo | [bf3c36b5…51a805](https://testnet.zecblock.com/tx/bf3c36b53a1ca5e6606344e22180d25c2310107f55a04248fface2ed8d51a805), Zcash testnet block 4,785,148 |
| Contract `ShieldedPass` | [0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C](https://testnet.bscscan.com/address/0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C), BSC testnet |
| The watcher settled the payment and the contract minted pass 1 | [0xfec694f8…6aaed8](https://testnet.bscscan.com/tx/0xfec694f8c24ae530c2c2b3f75503043b8fb252bc9fc516a564f6997ad26aaed8), BSC testnet block 150,656,948 |

The buyer paid from a command-line Zcash wallet ([zcash-devtool](https://github.com/zcash/zcash-devtool)), not from Noir. The memo came from the same function the checkout page uses, and a script sent it, not the page. We held both the buyer's and the merchant's keys.

Check what the contract recorded. It only reads, and needs no key:

```bash
npm run prove:live-run
```

## Try it

Open https://zatgate.pages.dev and watch it replay our testnet payment, or change the pass and the address to simulate your own order. Scroll to follow the payment step by step. Then open the checkout, press "Use an example" next to the address field and "Preview the order". Change the reader in "What … can read" to see which lines the buyer, the merchant and everyone else get.

![The checkout after an order is written. The boat waits in the lock, and the card shows the pass, its holder and the order hash](docs/checkout.png)

The contract is on BSC testnet, but the merchant's watcher is started only for test runs. The public checkout therefore stays in preview mode and takes no payment.

## Hackathon requirements

Track: Shielded Labs × NoirWallet (ZEC), BNB Chain Privacy Hackathon. "Met" means you can check it today.

| Requirement or judging line | Where | State |
|---|---|---|
| One verifiable end-to-end ZEC flow | [watcher](watcher/main.ts), [contracts](contracts/src/ZecPayable.sol) | Met on 26 December 2026: [one payment, one pass](#the-live-testnet-run) |
| Meaningful connection to BNB Chain | [`ZecPayable`](contracts/src/ZecPayable.sol) lets any BSC contract accept shielded ZEC | Met: [contract](https://testnet.bscscan.com/address/0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C) on BSC testnet, and `npm run prove:local` |
| Noir Wallet Zcash adapter (encouraged) | [web/src/zcash.ts](web/src/zcash.ts) | Built, tried with a stand-in wallet, not with the extension. The live run used another wallet |
| Demo or run instructions | [Live page](https://zatgate.pages.dev), [Run it](#run-it) | Met. The public checkout is in preview mode |
| GitHub repo with setup | This README | Met |
| Transaction hashes as evidence | [Submission sheet](docs/submission.md#evidence) | Met: a Zcash transaction and the BSC transaction it caused |
| Problem, ZEC use case, value to BNB Chain | [The problem](#the-problem), [Who it is for](#who-it-is-for) | Met |
| Practical ZEC adoption | ZEC holders can buy from a BSC contract without bridging or selling | Shown once on testnet, with our own test wallets |
| User experience | One Zcash payment, no BNB and no EVM wallet for the buyer | Visible in preview |
| X post and video pitch | | Not published yet |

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

## Who it is for

Someone selling tickets, access or items through a BSC contract, whose buyers hold shielded ZEC. The seller gets ZEC without a bridge, and the buyer's BSC history shows no payment. The seller has to run the watcher.

## What an observer sees

Before and after, for one pass bought by one buyer:

| Observer on BNB Chain sees | Ordinary token checkout | Zatgate |
|---|---|---|
| Buyer's paying wallet | yes, with its balance and history | no |
| Amount paid | yes | not recorded (the list price is public) |
| Who receives the pass | yes | yes |
| Order details | whatever the contract stores | a hash of the memo |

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
| Contracts | Real. [Deployed on BSC testnet](https://testnet.bscscan.com/address/0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C), with 4 Foundry tests. |
| Watcher | Real. It read our order on Zcash testnet and settled it on BSC testnet, once. The repeat, the short payment and the stray memo were tried only with simulated payments on a local chain. |
| Noir Wallet payment | Wired through `@rhea-finance/zcash-wallet-adapter`. Accepting, rejecting, a missing wallet and a mainnet wallet were tried with a stand-in. Not yet tried against the extension. The live run was paid from a command-line wallet. |
| Live page | Preview mode: real memo and hash, computed in your browser. Nothing is sent. |

## Run it

To see the page locally (Node 22.18+):

```bash
git clone https://github.com/irham3/zatgate && cd zatgate
```

```bash
npm install
```

```bash
npm run dev
```

## Test

The contract tests need [Foundry](https://getfoundry.sh) and two libraries.

```bash
git clone --depth 1 https://github.com/foundry-rs/forge-std contracts/lib/forge-std
```

```bash
git clone --depth 1 --branch v5.4.0 https://github.com/OpenZeppelin/openzeppelin-contracts contracts/lib/openzeppelin-contracts
```

```bash
npm test
```

This one runs the deploy script and the watcher against a local chain. The Zcash notes are simulated; the rest is the shipped code. It sends five payments and expects two passes.

```bash
npm run prove:local
```

This one decrypts four real payments on Zcash testnet with a public test key. It only reads.

```bash
npm run prove:testnet-read
```

## Run it on testnet

Use two fresh testnet keys. The deployer becomes the permanent `merchant`, who sets prices and can replace the watcher's key, so keep it off the server. The second key is the watcher's (`ATTESTER_ADDRESS`), which only settles and pays gas.

```bash
cast wallet import merchant --interactive
```

```bash
ATTESTER_ADDRESS=0xWatcherAddress forge script contracts/script/Deploy.s.sol --root contracts --rpc-url https://data-seed-prebsc-1-s1.bnbchain.org:8545 --account merchant --legacy --with-gas-price 0.1gwei --broadcast
```

Keep the gas price flags: without them `forge` estimated almost zero on BSC testnet.

Copy `.env.example` to `.env`, fill it in, then start the watcher:

```bash
npm run watch
```

## Addresses and transaction hashes

Our own payment, contract and mint are under [the live testnet run](#the-live-testnet-run).

The watcher's library also decrypts these four real shielded payments. `npm run prove:testnet-read` repeats it, and only reads.

| Block | Zcash testnet transaction | Decrypted amount |
|---|---|---|
| 4,748,101 | [700a3016…4b50cd](https://testnet.zecblock.com/tx/700a301643c2ff605dd0be03aa54a5b6c0c1175cdbd66a396e003f71944b50cd) | 0.001 TAZ |
| 4,748,116 | [bf0ada9d…f75701](https://testnet.zecblock.com/tx/bf0ada9d6e0b3cac984274c5658afc6315e10f75ae7fe671323c937e9cf75701) | 0.05 TAZ |
| 4,748,153 | [9b466dc2…3fab75](https://testnet.zecblock.com/tx/9b466dc2bba75fcbe94a37851665566d9d35edb34bc745ef4f184ac3e63fab75) | 0.01 TAZ |
| 4,748,167 | [3767a3af…6874e9](https://testnet.zecblock.com/tx/3767a3afbc82293dd3850841ce039ea57de5dd609780e7a620599d71616874e9) | 0.2595 TAZ |

Other people sent them to a public test wallet, so they carry no order. The [submission sheet](docs/submission.md) keeps the full list.

## Layout

| Path | What |
|---|---|
| `contracts/` | `ZecPayable`, `ShieldedPass`, tests, deploy script, and in `src/examples/` the three contracts shown on the landing page |
| `watcher/` | reads payments with the viewing key, settles on BSC |
| `web/` | static site: landing page, checkout, 404 |
| `shared/` | memo format, ABI, chain |

Licensed under [MIT](LICENSE).

The BNB Chain, Zcash and Noir Wallet logos belong to their owners, who do not endorse Zatgate. [Sources](web/public/brand/partners/SOURCES.md)
