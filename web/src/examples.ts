// These are the files `forge build` compiles, not copies of them. Only the import path is the installed one.
import membership from '../../contracts/src/examples/Membership.sol?raw';
import passShop from '../../contracts/src/examples/PassShop.sol?raw';
import storeCredit from '../../contracts/src/examples/StoreCredit.sol?raw';
import { el } from './dom.ts';
import { animate, EASE, say, stagger, still } from './motion.ts';

interface Example {
  file: string;
  outcome: string;
  code: string;
}

const example = (file: string, outcome: string, source: string): Example => ({ file, outcome, code: source.replace(/^\/\/ SPDX.*\n/, '').replace('../ZecPayable.sol', 'zatgate/ZecPayable.sol').trim() });

const EXAMPLES: Record<string, Example> = {
  pass: example('PassShop.sol', 'The buyer gets an NFT pass at the address in the order. This one needs OpenZeppelin too.', passShop),
  member: example('Membership.sol', 'Each payment adds 30 days to that address. This one needs OpenZeppelin too.', membership),
  credit: example('StoreCredit.sol', 'The balance grows by the listed price, in zatoshi.', storeCredit),
};

const TOKENS = /(\/\/.*$)|\b(pragma|solidity|import|from|contract|is|constructor|function|internal|override|mapping|public|address|uint256|uint32|bytes32|if|days)\b|\b(ZecPayable|_onZecPaid)\b/g;

function paint(line: string): HTMLElement {
  const row = Object.assign(document.createElement('span'), { className: 'ln' });
  let end = 0;
  for (const match of line.matchAll(TOKENS)) {
    const className = match[1] ? 'c' : match[2] ? 'k' : 't';
    row.append(line.slice(end, match.index), Object.assign(document.createElement('span'), { className, textContent: match[0] }));
    end = match.index + match[0].length;
  }
  row.append(`${line.slice(end)}\n`);
  return row;
}

function show(key: string): void {
  const picked = EXAMPLES[key];
  if (!picked) return;
  say(el('file'), picked.file);
  say(el('outcome'), picked.outcome);
  const lines = picked.code.split('\n');
  const hook = lines.findIndex((line) => line.includes('_onZecPaid'));
  const rows = lines.map(paint);
  rows.slice(hook, -1).forEach((row) => row.classList.add('new'));
  el('source').replaceChildren(...rows);
  if (!still) animate(rows, { opacity: [0, 1], x: [10, 0] }, { duration: 0.25, delay: stagger(0.012), ease: EASE });
}

/** The editor: pick what a payment unlocks, and read the contract that does it. */
export function startExamples(): void {
  el('uses').addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement) show(event.target.value);
  });
  show('pass');
}
