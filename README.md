<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
  <img alt="Zatgate" src="docs/brand/logo-light.svg" height="56">
</picture>

[![CI](https://github.com/irham3/zatgate/actions/workflows/ci.yml/badge.svg)](https://github.com/irham3/zatgate/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/irham3/zatgate)](LICENSE)

Zatgate lets a BNB Chain contract take payment in shielded ZEC: the buyer needs only a Zcash wallet, and the contract acts when the merchant's view-only key sees the payment.

![The landing page. The install command on the left, a canal lock in the middle with a boat that carries a pass, and the contract on the right with the minted pass](docs/hero.png)

There is no swap and no bridge. The order travels inside the encrypted Zcash memo, and the merchant is paid in ZEC. Zatgate runs on public testnets, where it has settled a real shielded payment. [Security](SECURITY.md) says what it protects and who it trusts.

## Use it

**See it work:** open https://zatgate.pages.dev. It follows our real testnet payment and reads the pass from the contract. You need no wallet and no account. There is also a [2:14 film](https://youtu.be/ORCAaNdjEH0).

**Buy a test pass:** open the [checkout](https://zatgate.pages.dev/checkout.html), and pay free test ZEC from a Zcash testnet wallet. The page tells you when its watcher is not taking payments; you can still preview an order then.

**Add it to your contract:** in a Foundry project, with Node 22.18 or newer:

```bash
npm install https://github.com/irham3/zatgate/releases/download/v0.1.1/zatgate-0.1.1.tgz
```

Inherit `ZecPayable` and fill in one hook:

```solidity
import {ZecPayable} from "zatgate/ZecPayable.sol";

contract MyShop is ZecPayable {
    mapping(address member => uint256) public paidUntil;

    constructor(address watcher) ZecPayable(watcher) {}

    function _onZecPaid(address recipient, uint32, bytes32) internal override {
        paidUntil[recipient] = block.timestamp + 30 days;
    }
}
```

The [Quickstart](https://zatgate.pages.dev/docs.html#quickstart) goes from an empty folder to a paid test order: both keys, test money, deploying, prices and `npx zatgate watch`. The release page has `SHA256SUMS` for the file.

**Run only the watcher:** one file for macOS, Linux (glibc) or Windows, with nothing else to install. The script checks its SHA-256:

```bash
curl -fsSL https://zatgate.pages.dev/install.sh | sh
```

On Windows, in PowerShell: `irm https://zatgate.pages.dev/install.ps1 | iex`. Then `zatgate init` and `zatgate watch`. Apple and Microsoft have not signed the files.

**Check our payment yourself:** in the folder where you installed it. It needs no key and only reads:

```bash
npx zatgate check
```

## The problem

Buying something on BNB Chain ties the purchase to your wallet, and through it to your balance and history. People who hold shielded ZEC can't spend it in a BSC app without bridging or selling it first.

Zatgate is for someone who sells tickets, access or items through a BSC contract to buyers who hold shielded ZEC. The seller gets ZEC without a bridge and has to run the watcher. The buyer's BSC history shows no payment.

## The live testnet run

On 26 December 2026 one shielded payment on Zcash testnet became one pass on BSC testnet.

| Step | On chain |
|---|---|
| Shielded payment of 0.001 TAZ, order in the memo | [bf3c36b5…51a805](https://testnet.zecblock.com/tx/bf3c36b53a1ca5e6606344e22180d25c2310107f55a04248fface2ed8d51a805), Zcash testnet block 4,785,148 |
| Contract `ShieldedPass` | [0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C](https://testnet.bscscan.com/address/0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C), BSC testnet |
| The watcher settled the payment and the contract minted pass 1 | [0xfec694f8…6aaed8](https://testnet.bscscan.com/tx/0xfec694f8c24ae530c2c2b3f75503043b8fb252bc9fc516a564f6997ad26aaed8), BSC testnet block 150,656,948 |

The buyer paid from a command-line Zcash wallet ([zcash-devtool](https://github.com/zcash/zcash-devtool)), not from Noir. The memo came from the same function the checkout page uses, and a script sent it, not the page. We held both the buyer's and the merchant's keys. The [submission sheet](docs/submission.md#evidence) lists the evidence and what each piece proves.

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

The checkout on the site uses the same settling code in a Cloudflare Worker. It cannot scan the chain, so the buyer's browser sends it the transaction id and the memo. It mints at most 50 passes a day.

![The checkout after an order is written. The boat waits in the lock, and the card shows the pass, its holder and the order hash](docs/checkout.png)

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
- At the hosted checkout, Cloudflare can see your IP address next to the transaction id and the memo.
- Underpayments are not minted and are not refunded automatically.
- The page refuses mainnet Zcash addresses.
- `npm audit` reports advisories in dependencies of the wallet adapter (its swap and lending SDKs). Zatgate imports only the wallet entry point.

The [threat model](THREAT-MODEL.md) goes through each case.

## What is real and what is simulated

| Part | State |
|---|---|
| Contracts | Real. [Deployed on BSC testnet](https://testnet.bscscan.com/address/0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C), with 4 Foundry tests. |
| Watcher | Real. It read our order on Zcash testnet and settled it on BSC testnet, once. The repeat, the short payment and the stray memo were tried only on a local chain. |
| Hosted checkout | Tested on one computer: from the checkout page, it read our real Zcash payment and minted on a local copy of the live contract, with the same bytecode, watcher key and prices. It has not settled a payment on BSC testnet yet. |
| Noir Wallet payment | Wired through `@rhea-finance/zcash-wallet-adapter`. Accepting, rejecting, a missing wallet and a mainnet wallet were tried with a stand-in. Not yet tried against the extension. |
| Landing page | Shows the run above, and reads its pass from the contract each minute. The output under "Run the watcher" is from a local chain. |

## Contributing

You need Node 22.18 or newer and [Foundry](https://getfoundry.sh).

```bash
git clone https://github.com/irham3/zatgate && cd zatgate && npm install
```

```bash
git clone --depth 1 https://github.com/foundry-rs/forge-std contracts/lib/forge-std
```

```bash
git clone --depth 1 --branch v5.4.0 https://github.com/OpenZeppelin/openzeppelin-contracts contracts/lib/openzeppelin-contracts
```

| Command | What it does |
|---|---|
| `npm run dev` | Serves the site |
| `npm run lint`, `npm run build`, `npm test` | What CI runs |
| `npm run check` | Decrypts four public testnet payments and reads our settled order |
| `npm run prove:local` | Runs the deploy script and the watcher on a local chain with simulated Zcash notes: five payments, two passes |
| `npm run prove:hosted` | Runs the Worker on a local chain against our real Zcash payment. Needs our viewing key in `ZEC_UFVK` |
| `npm run pack:release` | Builds the release file and `SHA256SUMS` in `release/` |
| `npm run watcher:deploy` | Maintainer only: puts the Worker online and points the site at it |

| Path | What |
|---|---|
| `contracts/` | `ZecPayable`, `ShieldedPass`, tests, deploy script, and in `src/examples/` the three contracts shown on the landing page |
| `watcher/` | Reads payments with the viewing key, settles on BSC |
| `hosted/` | The same till as a Cloudflare Worker, with its Zcash reader in Rust |
| `cli/` | The `zatgate` command |
| `web/` | The site: landing page, checkout, docs, 404 |
| `shared/` | Memo format, payment link, ABI, chain |

Report a security problem as described in [SECURITY.md](SECURITY.md).

Licensed under [MIT](LICENSE).

The BNB Chain, Zcash and Noir Wallet logos belong to their owners, who do not endorse Zatgate. [Sources](web/public/brand/partners/SOURCES.md)
