# HackQuest form (draft)

**Name:** Zatgate
**Track:** Shielded Labs x NoirWallet: Bringing ZEC to BNB Chain
**One sentence:** Zatgate lets any BNB Chain contract take payment in shielded ZEC: the buyer needs only a Zcash wallet, and the contract acts when the merchant's view-only key sees the payment.

**Problem:** Paying on BNB Chain exposes the payer's wallet. ZEC holders have private money but BNB Chain apps cannot take it without a bridge or a sale.

**ZEC use case:** A shielded payment with the order in the encrypted memo, verified with a view-only key, triggering a contract on BSC.

**Value to BNB Chain:** ZEC holders become customers of BSC apps without holding BNB. A developer adds it by inheriting one contract.

**Who would use it:** ticket sellers, memberships, paid content and agent services on BSC that want to accept private payment.

**Links:** codebase `[owner]` · app `[owner]` · X post `[owner]` · video `[owner]`
**Evidence:** Zcash txid `[after testnet run]` · BSC tx `[after testnet run]` · contract `[after deploy]`

# X post (draft, post only after the testnet run)

I built Zatgate for the BNB Chain Privacy Hackathon: pay with shielded ZEC, get the thing on BNB Chain. No BNB, no EVM wallet connection, and your ZEC address never appears on BSC. Testnet demo and code: [links] @BNBCHAIN @noir_wallet
