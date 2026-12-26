/** Who can read each line of an order. This table is the privacy claim the page makes. */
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
  buyer: 'All 6 lines. The buyer wrote the order.',
  merchant: "5 of 6 lines. The viewing key opens the amount and the memo, but doesn't show which Zcash address paid.",
  public: '3 of 6 lines. They see who holds a pass and its list price, but not who paid, the amount sent or the memo.',
};
