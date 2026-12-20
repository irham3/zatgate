# Security

Zatgate is a hackathon project. It runs on testnet only and has not been audited. Do not use it with real funds.

## Reporting a problem

Open a [private security advisory](https://github.com/irham3/zatgate/security/advisories/new). If that page is not available to you, open an issue that asks for a private channel and leave the details out of it.

## Keys

| Key | Where it lives | If it leaks |
|---|---|---|
| Merchant (deployer) | Offline, never on the watcher's server | The thief sets prices and replaces the attester. It cannot be changed, so deploy a new contract. |
| Attester | `.env` on the watcher's server | The thief can mint passes without payment. The merchant calls `setAttester` with a new address. |
| Zcash viewing key | `.env` on the watcher's server | The thief reads every incoming payment and memo, and cannot spend. Move to a new Zcash account. |

Never commit `.env`. [`.env.example`](.env.example) lists the variables with empty values.

Known limits are in [THREAT-MODEL.md](THREAT-MODEL.md).
