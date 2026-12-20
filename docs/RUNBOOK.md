# Testnet run (owner steps, no real money)

About an hour, most of it waiting for faucets and confirmations.

## 1. Zcash wallet
1. Install Noir Wallet from the Chrome Web Store (link on https://zknoir.com).
2. Settings > Developer Settings > **Testnet Mode**. Create two accounts: buyer and merchant.
3. Request TAZ for the buyer's shielded (`utest1`) address: https://faucet.testnet.valargroup.dev (0.125 per day).
4. From the merchant account, copy the shielded address and export the viewing key (account page > export viewing key).

## 2. BSC testnet
1. Make a fresh key for the deployer/watcher: `cast wallet new`. Testnet only.
2. Get tBNB for it: https://www.bnbchain.org/en/testnet-faucet
3. Deploy, with `ATTESTER_ADDRESS` set to that key's address:

```bash
ATTESTER_ADDRESS=0xYourAddress forge script script/Deploy.s.sol --root contracts --rpc-url https://data-seed-prebsc-1-s1.bnbchain.org:8545 --private-key $ATTESTER_PRIVATE_KEY --broadcast
```

## 3. Configure
`cp .env.example .env`, then fill it. `ZEC_START_HEIGHT` is the current testnet height (shown on the faucet page). Do not paste the viewing key or private key into any chat.

## 4. Run
```bash
npm run watch
```
```bash
npm run dev
```
Open the page, create an order with a BSC address you control, pay with Noir. The watcher prints both transaction ids and writes `evidence.jsonl`.

## 5. Record the evidence
Copy the Zcash txid and BSC tx hash from `evidence.jsonl` into the README ("Evidence" section) with explorer links: `https://testnet.zecblock.com/tx/<txid>` and `https://testnet.bscscan.com/tx/<hash>`.

## Check first
These have not been tried against a live wallet yet:
- the watcher decrypting a note sent by Noir (`@ledgerhq/zcash-utils`; fallback: `zcash/zcash-devtool`);
- the Noir approval flow through the adapter;
- the public BSC RPC accepting the page's reads.

## Publish
Static site: `npm run build`, upload `dist/` (GitHub Pages or Vercel). The `VITE_*` values are baked in and are public by design.
