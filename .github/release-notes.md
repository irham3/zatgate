Take shielded ZEC in a contract on BNB Chain. Testnet only, and not audited.

**Add it to a contract.** `zatgate-<version>.tgz` is the Solidity contract and the watcher as one package for npm, pnpm or bun.

**Run only the watcher.** One file per system, with nothing else to install:

```
curl -fsSL https://zatgate.pages.dev/install.sh | sh
```

On Windows, in PowerShell:

```
irm https://zatgate.pages.dev/install.ps1 | iex
```

Each file was started and installed on its own system before this release. The Linux files need glibc. None of them is signed by Apple or Microsoft, so a file you download in a browser may be held back by the system.

Setup: https://zatgate.pages.dev/docs.html
