import { el, write } from './dom.ts';
import { say } from './motion.ts';

interface System {
  install: string;
  /** What starts the program after this install. */
  command: string;
}

const SYSTEMS: Record<string, System> = {
  unix: { install: 'curl -fsSL https://zatgate.pages.dev/install.sh | sh', command: 'zatgate' },
  windows: { install: 'irm https://zatgate.pages.dev/install.ps1 | iex', command: 'zatgate' },
  npm: { install: 'npm install https://github.com/irham3/zatgate/releases/download/v0.1.1/zatgate-0.1.1.tgz', command: 'npx zatgate' },
};

function show(key: string): void {
  const system = SYSTEMS[key];
  if (!system) return;
  say(el('cmd-system'), system.install);
  write(el('cmd-init'), `${system.command} init`);
  write(el('cmd-watch'), `${system.command} watch`);
}

/** The watcher's install line for the visitor's own system, with the others one press away. */
export function startSystems(): void {
  const choice = el('systems');
  choice.addEventListener('change', (event) => {
    if (event.target instanceof HTMLInputElement) show(event.target.value);
  });
  const windows = choice.querySelector<HTMLInputElement>('[value=windows]');
  if (windows && navigator.userAgent.includes('Windows')) {
    windows.checked = true;
    show('windows');
  }
}
