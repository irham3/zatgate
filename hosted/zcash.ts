/** A transaction as a lightwalletd server returned it. The caller must still check its id. */
export interface RawTransaction {
  bytes: Uint8Array;
  /** 0 while the transaction is not mined. */
  height: number;
}

export interface Mined {
  height: number;
  confirmations: number;
}

const DATA = 0;
const HASH_FIELD = 0x1a;
const TIMEOUT_MS = 8000;

const readVarint = (bytes: Uint8Array, start: number): [value: number, next: number] => {
  let value = 0;
  let at = start;
  for (let scale = 1; ; scale *= 128) {
    const byte = bytes[at++];
    if (byte === undefined) throw new Error('The Zcash server sent a cut-off answer');
    value += (byte & 127) * scale;
    if (byte < 128) return [value, at];
  }
};

/** Reads the `RawTransaction` message: field 1 is the transaction, field 2 its height. */
export function parseRawTransaction(message: Uint8Array): RawTransaction | null {
  let bytes: Uint8Array | null = null;
  let height = 0;
  for (let at = 0; at < message.length; ) {
    const [tag, start] = readVarint(message, at);
    const [value, next] = readVarint(message, start);
    if (tag === 10) {
      if (next + value > message.length) throw new Error('The Zcash server sent a cut-off answer');
      bytes = message.subarray(next, next + value);
      at = next + value;
    } else if (tag === 16) {
      height = value;
      at = next;
    } else throw new Error('The Zcash server sent an unknown field');
  }
  // Transactions that are not mined come back with height 0 or all bits set.
  return bytes && { bytes, height: height < 2 ** 32 ? height : 0 };
}

/** The first data frame of a gRPC-web answer, or null when the server knows nothing. */
export function firstFrame(answer: Uint8Array): Uint8Array | null {
  if (answer.length < 5 || answer[0] !== DATA) return null;
  const length = new DataView(answer.buffer, answer.byteOffset).getUint32(1);
  if (5 + length > answer.length) throw new Error('The Zcash server sent a cut-off answer');
  return answer.subarray(5, 5 + length);
}

export async function fetchTransaction(server: string, txid: string): Promise<RawTransaction | null> {
  const hash = Uint8Array.from(txid.match(/../g) ?? [], (pair) => parseInt(pair, 16)).reverse();
  const body = Uint8Array.of(DATA, 0, 0, 0, hash.length + 2, HASH_FIELD, hash.length, ...hash);
  const response = await fetch(`${server}/cash.z.wallet.sdk.rpc.CompactTxStreamer/GetTransaction`, {
    method: 'POST',
    headers: { 'content-type': 'application/grpc-web+proto', 'x-grpc-web': '1' },
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`The Zcash server answered ${response.status}`);
  const frame = firstFrame(new Uint8Array(await response.arrayBuffer()));
  return frame && parseRawTransaction(frame);
}

/** Asks an explorer that runs its own node, so one lying server cannot mint a pass. */
export async function fetchMined(explorer: string, txid: string): Promise<Mined | null> {
  const response = await fetch(`${explorer}/api/tx/${txid}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The Zcash explorer answered ${response.status}`);
  const { blockHeight, confirmations, isCanonical } = (await response.json()) as Record<string, unknown>;
  // The explorer sends the height as text, and null while there is none. Number(null) is 0.
  const height = Number(blockHeight);
  if (isCanonical !== true || !Number.isInteger(height) || height <= 0 || typeof confirmations !== 'number') return null;
  return { height, confirmations };
}
