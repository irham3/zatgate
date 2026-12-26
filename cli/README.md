# Zatgate

Take shielded ZEC in a contract on BNB Chain. Testnet only, and not audited.

- `contracts/ZecPayable.sol`: inherit it and decide what a payment unlocks.
- `npx zatgate watch`: reads incoming payments with a view-only key and settles them on your contract.
- `import { buildMemo, orderRef, paymentUri } from 'zatgate'`: writes the order into the payment on your own page.

Try it without a key:

```bash
npx zatgate check
```

Guide: https://zatgate.pages.dev/docs.html
