import deployment from '../../shared/deployment.json';
import { parsePayment, parseStatus, type Closed, type PaymentReport, type PaymentState, type TillStatus } from '../../shared/till.ts';

const local: unknown = import.meta.env.VITE_WATCHER_URL;
/** The hosted watcher, or null while nobody has put one online. */
const watcher: string | null = typeof local === 'string' && local ? local : deployment.watcher;

const ask = (path: string, limitMs: number, init?: RequestInit): Promise<Response> => fetch(`${watcher}${path}`, { ...init, signal: AbortSignal.timeout(limitMs) });

export async function tillStatus(): Promise<TillStatus> {
  if (!watcher) return { open: false, reason: 'setup' };
  try {
    const status = parseStatus(await (await ask('/status', 10_000)).json());
    if (!status) throw new Error('The watcher sent an answer this page does not know');
    // Mainnet addresses start with u1. Refuse them so a demo can never move real ZEC.
    return status.open && !status.merchant.startsWith('utest1') ? { open: false, reason: 'setup' } : status;
  } catch (error) {
    console.error('Watcher status', error);
    return { open: false, reason: 'network' };
  }
}

/** Tells the watcher which Zcash transaction to look at. */
export async function reportPayment(report: PaymentReport): Promise<PaymentState> {
  const response = await ask('/payments', 60_000, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(report) });
  if (!response.ok && response.status !== 429) throw new Error(`The watcher answered ${response.status}`);
  const state = parsePayment(await response.json());
  if (!state) throw new Error('The watcher sent an answer this page does not know');
  return state;
}

export const CLOSED: Record<Closed, string> = {
  setup: 'Payments are not open yet: the watcher that settles them is not online. You can preview an order here, and nothing is sent.',
  key: "Payments are paused: the watcher's key no longer fits the contract. You can still preview an order.",
  gas: 'Payments are paused: the watcher has run out of test BNB for gas. You can still preview an order.',
  busy: "Today's limit of passes is reached. Payments open again after midnight UTC. You can still preview an order.",
  network: 'Payments are paused: the watcher did not answer. You can still preview an order.',
};
