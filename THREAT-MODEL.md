# Threat model

What Zatgate protects, who it trusts, and what it does not defend against. It describes the code in this repository, which has run once on public testnets and has not been audited.

## What is protected

- The link between a buyer's Zcash funds and the BSC address that receives the pass.
- One payment mints at most one pass.
- The merchant's ZEC: nothing on the server can spend it.

## Trust boundaries

```mermaid
flowchart LR
  B[Buyer's Zcash wallet] -->|shielded payment with memo| Z[(Zcash testnet)]
  Z -->|compact blocks over gRPC| L[lightwalletd server]
  L --> W[Merchant watcher: viewing key and attester key]
  W -->|settle| C[(Contract on BSC testnet)]
  P -.->|transaction id and memo| H[Hosted till on Cloudflare: viewing key and attester key]
  L --> H
  H -->|settle| C
  P[Checkout page] -.->|merchant address and memo| B
```

| Party | Trusted for | Not trusted for |
|---|---|---|
| Merchant and watcher | Saying whether a payment arrived | Spending the buyer's funds; using one payment twice |
| Cloudflare, for the hosted till | Keeping both secrets, running the code we deployed | Spending |
| lightwalletd server | Reporting only mined transactions, and all of them | Spending |
| Checkout page host | Showing the right Zcash address | Holding any secret |
| BSC contract | Price, one-time use, access control | Checking the Zcash payment itself |

## Threats

| Threat | What happens | Defence | Left over |
|---|---|---|---|
| Dishonest merchant | Takes payment and does not mint, or mints without payment | None on chain | The buyer trusts the merchant, as at any checkout |
| Stolen attester key | Passes minted without payment | Merchant rotates it with `setAttester` | Passes already minted stay |
| Same payment submitted twice | Second mint | `settled[paymentId]` rejects it | |
| Underpayment | No pass | Watcher skips it; the price is read from the contract | No automatic refund |
| Recipient contract rejects the NFT | Settlement reverts | Gas limit on `settle`; the watcher skips the order, and records each transaction before sending it so a retry does not pay twice | The merchant may pay gas once |
| Watcher restarts | Old payments scanned again | `settled` on chain | Rescan gets slower over time |
| Chain reorganisation on Zcash | A pass for a payment that disappears | `ZEC_CONFIRMATIONS` | The default is 1, which is low for anything of value |
| Malicious lightwalletd | Withholds payments, or reports one that was never mined | Run your own server, or point `ZEC_GRPC_URL` at one you trust | `npx zatgate watch` does not verify inclusion itself. The hosted till asks a second, independent explorer before it mints |
| Tampered checkout page | Buyer pays the wrong address | Content security policy in `web/public/_headers` and `vercel.json` | The buyer should check the address in the wallet |
| Flood of reports to the hosted till | The till is busy for others | 90 requests per visitor and 900 in total per 10 minutes, at most 10 waiting payments per visitor, a small body limit, retries that slow down. A whole IPv6 /64 counts as one visitor | A determined flood can still close it for a while |
| Hosted till drained of gas | No more passes | At most 50 passes a day, and only for a real payment at the listed price; it closes itself when gas runs low | The owner tops it up by hand |

## Privacy that Zatgate does not give

- The BSC address that receives the pass is public. Use a new one to keep it apart from other activity.
- Someone watching both chains can match a mint to a shielded transaction by timing.
- A contract sells few items at public prices, so the item tells an observer the list price.
- The merchant sees the amount and the memo of each payment.
- Zatgate does nothing to hide the buyer's IP address from the page host or RPC servers.
- The hosted till receives the transaction id and the memo from the buyer's browser, so Cloudflare can see the buyer's IP address next to them. A watcher you run yourself finds payments alone and needs no report.
