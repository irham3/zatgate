import deployment from '../../shared/deployment.json';
import type { Closed, PaymentReport, PaymentState, TillStatus } from '../../shared/till.ts';

const local: unknown = import.meta.env.VITE_WATCHER_URL;
/** The hosted watcher, or null while nobody has put one online. */
const watcher: string | null = typeof local === 'string' && local ? local : deployment.watcher;

const ask = (path: string, limitMs: number, init?: RequestInit): Promise<Response> => fetch(`${watcher}${path}`, { ...init, signal: AbortSignal.timeout(limitMs) });

export async function tillStatus(): Promise<TillStatus> {
  if (!watcher) return { open: false, reason: 'setup' };
  try {
    const status = (await (await ask('/status', 10_000)).json()) as TillStatus;
    // Mainnet addresses start with u1. Refuse them so a demo can never move real ZEC.
    return status.open && !status.merchant.startsWith('utest1') ? { open: false, reason: 'setup' } : status;
  } catch {
    return { open: false, reason: 'network' };
  }
}

/** Tells the watcher which Zcash transaction to look at. */
export async function reportPayment(report: PaymentReport): Promise<PaymentState> {
  const response = await ask('/payments', 60_000, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) });
  if (!response.ok && response.status !== 429) throw new Error(`The watcher answered ${response.status}`);
  return (await response.json()) as PaymentState;
}

export const CLOSED: Record<Closed, string> = {
  setup: 'The watcher is not online yet, so this page takes no payment.',
  key: "The watcher's key no longer fits the contract, so this page takes no payment.",
  gas: 'The watcher has run out of test BNB for gas, so this page takes no payment.',
  busy: "Today's limit of passes is reached. Payments open again after midnight UTC.",
  network: 'The watcher did not answer, so this page takes no payment right now.',
};
