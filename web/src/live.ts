import { buildMemo, orderRef } from '../../shared/memo.ts';

/** The live run of 26 December 2026. docs/submission.md holds the evidence. */
const order = { itemId: 1, recipient: '0x90C1AC6088947e360678d974c5e8e9e88Da33FcB', nonce: '1d3d39ed80eb8310' } as const;
const memo = buildMemo(order);

export const LIVE = { ...order, memo, contract: '0x1dDeaC7F42c4De8050F617037bfF33092DE4E59C', ref: orderRef(memo) } as const;
