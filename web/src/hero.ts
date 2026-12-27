import { el, shorten, write } from './dom.ts';
import { END, openFilm } from './film.ts';
import filmUrl from './lock-film/hero.mp4';
import { LIVE } from './live.ts';
import { say } from './motion.ts';

const REFRESH_MS = 60_000;

function storyAt(t: number): string {
  if (t === 0) return 'The payment waits at the first gate';
  if (t < 0.95) return 'The private payment enters the lock';
  if (t < 2.02) return 'The ZEC stays with the merchant';
  if (t < 2.7) return 'The contract checks the order';
  if (t < 3.9) return 'Only the pass goes through';
  return 'Pass delivered. The payer stays private';
}

/** Asks the contract itself for the pass of the live order, and says when it answered. */
async function readContract(): Promise<void> {
  try {
    const { passReader } = await import('./chain.ts');
    const found = await passReader(LIVE.contract).storedPass(LIVE.ref);
    if (!found) throw new Error('No pass is stored for this order');
    write(el('verdict'), `Pass #${found.token} minted`);
    write(el('stored-owner'), shorten(found.owner));
    write(el('read-at'), `Read at ${new Date().toLocaleTimeString('en-GB')}, block ${found.block.toLocaleString('en')}`);
  } catch (error) {
    console.error('Contract read', error);
    write(el('read-at'), 'BSC testnet did not answer. Trying again soon');
  }
}

function followContract(): void {
  void readContract();
  window.setInterval(() => {
    if (!document.hidden) void readContract();
  }, REFRESH_MS);
}

/** The first screen: the install command, our live payment going through the lock, and what the contract holds now. */
export function startHero(): void {
  el('managers').addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement) say(el('manager'), event.target.value);
  });
  const film = openFilm(el('hero-film'), filmUrl);
  window.addEventListener('load', () => {
    void film.play(0, END, (t) => say(el('say'), storyAt(t)));
    followContract();
  }, { once: true });
}
