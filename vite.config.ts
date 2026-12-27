import { defineConfig, type Plugin } from 'vite';
import deployment from './shared/deployment.json' with { type: 'json' };

/** What the checkout does today. It sells passes only once the hosted watcher has an address. */
const TILL: Record<string, string> = deployment.watcher
  ? { action: 'Buy a test pass', title: 'Buy a pass with <br>private ZEC', lead: 'You pay on Zcash. The pass arrives on BNB Chain, at any address you pick.' }
  : { action: 'Preview a test pass', title: 'Preview a pass <br>paid in private ZEC', lead: 'Pick a pass and an address. See the order a buyer sends, and who can read it.' };

const tillWords: Plugin = {
  name: 'till-words',
  transformIndexHtml: { order: 'pre', handler: (html) => html.replace(/\{\{till-(\w+)\}\}/g, (whole, key: string) => TILL[key] ?? whole) },
};

export default defineConfig({
  root: 'web',
  envDir: '..',
  plugins: [tillWords],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    // The production policy allows files from this site only, so nothing may become a data: URL.
    assetsInlineLimit: 0,
    rolldownOptions: { input: ['web/index.html', 'web/checkout.html', 'web/docs.html', 'web/404.html'] },
  },
});
