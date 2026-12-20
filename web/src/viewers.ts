/** Who can read each line of the ticket. This table is the privacy claim the page makes. */
export type Viewer = 'buyer' | 'merchant' | 'public';
export type Field = 'from' | 'amount' | 'memo' | 'pass' | 'owner' | 'ref';

const READERS: Record<Field, readonly Viewer[]> = {
  // A shielded note tells the recipient the amount and memo, never the sender's address.
  from: ['buyer'],
  amount: ['buyer', 'merchant'],
  memo: ['buyer', 'merchant'],
  pass: ['buyer', 'merchant', 'public'],
  owner: ['buyer', 'merchant', 'public'],
  ref: ['buyer', 'merchant', 'public'],
};

export const canRead = (field: Field, viewer: Viewer): boolean => READERS[field].includes(viewer);

export const VIEWER_NOTE: Record<Viewer, string> = {
  buyer: 'You wrote the order, so you can read all of it.',
  merchant: 'The viewing key opens the amount and the memo. It does not show which Zcash address paid.',
  public: 'BNB Chain records the pass, its owner and a hash of the memo. The list price of each pass is public on the contract.',
};
