# Submission sheet

BNB Chain Privacy Hackathon, track Shielded Labs × NoirWallet: Bringing ZEC to BNB Chain. Requirements are taken from the [hackathon page](https://www.hackquest.io/hackathons/BNB-Privacy-Hackathon), read on 23 December 2026. "Met" means a reader can check it today.

<p>
  <a href="https://www.bnbchain.org/"><picture><source media="(prefers-color-scheme: dark)" srcset="../web/public/brand/partners/bnb-chain-symbol.svg"><img alt="" src="../web/public/brand/partners/bnb-chain-symbol-black.svg" height="22"></picture> Built on BNB Chain</a> &nbsp;·&nbsp;
  <a href="https://z.cash/"><img alt="" src="../web/public/brand/partners/zcash-logo.svg" height="22"> Takes payment in Zcash</a> &nbsp;·&nbsp;
  <a href="https://docs.zknoir.com/"><img alt="" src="../web/public/brand/partners/noir-wallet-icon.png" height="22"> Uses the Noir Wallet adapter</a>
</p>

Zatgate has no swap and no bridge. The order travels inside the encrypted Zcash memo, and the merchant is paid in ZEC.

## Requirements

| Requirement | Where | State |
|---|---|---|
| At least one verifiable end-to-end flow with a meaningful connection to BNB Chain | [watcher](../watcher/main.ts), [ZecPayable](../contracts/src/ZecPayable.sol) | **Met.** On 26 December 2026 one shielded payment became one pass. [Transactions](#the-live-run) |
| Native ZEC (encouraged) | Shielded payment with the order in the memo | Met. The live run paid 0.001 TAZ, shielded, with the order in the memo |
| NoirWallet Zcash Wallet Adapter (encouraged) | [web/src/zcash.ts](../web/src/zcash.ts) | Built. Tried with a stand-in for the extension, not with Noir itself. The live run used a command-line wallet |
| Accessible demo or reproducible run instructions | [Live page](https://zatgate.pages.dev), [Use it](../README.md#use-it), [Quickstart](https://zatgate.pages.dev/docs.html#quickstart) | Met. The first screen shows the live payment and reads its pass from the contract. The checkout says whether its watcher takes payments |
| GitHub repository with setup and integration instructions | [README](../README.md) | Met |
| Verifiable evidence of the ZEC flow, such as transaction hashes | [Evidence](#evidence) | **Met.** Both transactions are linked |
| Problem, ZEC use case and value to BNB Chain | [README](../README.md#the-problem) | Met |
| App website | https://zatgate.pages.dev | Met |
| X post and video pitch | [Film published, 2:14](https://youtu.be/ORCAaNdjEH0) | **Partly met.** The X post is not published |

## The live run

| Step | On chain |
|---|---|
| Shielded payment of 0.001 TAZ, order in the memo | [bf3c36b5…51a805](https://testnet.zecblock.com/tx/bf3c36b53a1ca5e6606344e22180d25c2310107f55a04248fface2ed8d51a805), Zcash testnet block 4,785,148 |
| Contract `ShieldedPass` | [0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C](https://testnet.bscscan.com/address/0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C), BSC testnet |
| The watcher settled the payment and the contract minted pass 1 | [0xfec694f8…6aaed8](https://testnet.bscscan.com/tx/0xfec694f8c24ae530c2c2b3f75503043b8fb252bc9fc516a564f6997ad26aaed8), BSC testnet block 150,656,948 |

The buyer paid from a command-line Zcash wallet ([zcash-devtool](https://github.com/zcash/zcash-devtool)), not from Noir. The memo came from the same function the checkout page uses, and a script sent it, not the page. We held both the buyer's and the merchant's keys.

An outsider can check the contract's side with `npx zatgate check`: the command holds the memo of this test order, recomputes both hashes and compares them with the contract. That the memo sits inside the Zcash transaction can be read only with the buyer's or the merchant's key, because the payment is shielded. Sending the same settlement again from the watcher's address is refused with `AlreadySettled` (a read-only call, not a transaction).

## Evidence

| Claim | Check it | Real | Simulated |
|---|---|---|---|
| One payment crossed from Zcash testnet to BSC testnet | `npx zatgate check` | Payment, watcher, contract and pass | Nothing. Buyer and merchant were our own test wallets |
| The watcher's library decrypts shielded testnet payments | `npx zatgate check` | Four payments on Zcash testnet, for example [700a3016…50cd](https://testnet.zecblock.com/tx/700a301643c2ff605dd0be03aa54a5b6c0c1175cdbd66a396e003f71944b50cd) in block 4,748,101 | Nothing. The payments are strangers' payments to a public test phrase and carry no order. They were mined after testnet moved to NU8 at [block 4,726,000](https://github.com/zcash/librustzcash/blob/main/components/zcash_protocol/CHANGELOG.md) |
| A payment becomes a pass once, at the right price, for the right key | `npm run prove:local` | Deploy script, watcher, contract | The chain is local and the Zcash notes are written by the script |
| The hosted till settles a real Zcash payment once | `npm run prove:hosted` | The Worker, its Zcash reader, our testnet payment, the contract | The BNB chain is local. On 27 December 2026 we repeated it from the checkout page against a local copy of the live contract. The hosted till is online since then and recognises that payment as settled. No order has settled through it yet |
| Memo parsing, viewer rules and contract rules | `npm test` | The shipped code | |

The four payments:

| Block | Zcash testnet transaction | Decrypted amount |
|---|---|---|
| 4,748,101 | [700a3016…4b50cd](https://testnet.zecblock.com/tx/700a301643c2ff605dd0be03aa54a5b6c0c1175cdbd66a396e003f71944b50cd) | 0.001 TAZ |
| 4,748,116 | [bf0ada9d…f75701](https://testnet.zecblock.com/tx/bf0ada9d6e0b3cac984274c5658afc6315e10f75ae7fe671323c937e9cf75701) | 0.05 TAZ |
| 4,748,153 | [9b466dc2…3fab75](https://testnet.zecblock.com/tx/9b466dc2bba75fcbe94a37851665566d9d35edb34bc745ef4f184ac3e63fab75) | 0.01 TAZ |
| 4,748,167 | [3767a3af…6874e9](https://testnet.zecblock.com/tx/3767a3afbc82293dd3850841ce039ea57de5dd609780e7a620599d71616874e9) | 0.2595 TAZ |

Still open: Noir sending the order memo.

## Judging lines

| Criterion | Our answer | Weak point |
|---|---|---|
| Functionality | A shielded payment on Zcash testnet produced a pass on BSC testnet | One run, with our own wallets. The page and Noir were not part of it |
| Practical ZEC adoption | A ZEC holder pays from a Zcash wallet and needs no BNB, bridge or EVM wallet | No merchant uses it yet |
| Value to the BNB Chain ecosystem | Any contract accepts ZEC by inheriting one base contract and filling in one hook | The contract trusts the merchant's watcher |
| User experience | One payment. The page writes the memo, and shows what the buyer, the merchant and outsiders can each read | Testnet confirmations take minutes |
| Adoption potential | MIT licence, no fee, no token, one install line | Mainnet needs a refund path first. The [threat model](../THREAT-MODEL.md) lists what else |

## The idea

- **Who and why now:** people who hold shielded ZEC and want something sold by a BSC contract. Today they swap or bridge first.
- **Why privacy is essential:** an ordinary purchase shows the buyer's wallet, balance and history. Here BNB Chain never receives a payer address, because the payment stays in Zcash's shielded pool.
- **Why both chains are the core:** the encrypted Zcash memo carries the order, and the BSC contract acts on it. Remove either and nothing is left.
- **What is different:** the entries we read route ZEC through a swap to fund a BSC wallet. Zatgate does not swap. The merchant is paid in ZEC and the contract delivers.

## Other entries on this track

Read on 23 December 2026 from their public pages and READMEs. We did not run them.

| Entry | What it shows | Executed ZEC transaction shown |
|---|---|---|
| [VeilIntent](https://www.hackquest.io/projects/VeilIntent-Xn44zE) | Signed NEAR Intents quotes from BNB to ZEC, split into tranches, and a ZIP-321 link builder | None found |
| [VeilZec](https://github.com/newgodev/veilzec) | ZEC to BSC quotes through the Noir adapter, with a wallet simulator | None found |
| [StealthRoute BNB](https://github.com/Yuu078/stealthroute-bnb) | Five BSC testnet transactions, plus ZEC quotes | None found |
| [Veil](https://github.com/Prasannaverse13/veil-bnb-privacy) | Eight modules. Its README lists the ZEC swap as pending funds | None found |
| [ZeroLine](https://github.com/PhucPM89/zeroline-bnb) | Hash-locked swap with a transparent Zcash script, and a BSC testnet withdrawal | None found |
