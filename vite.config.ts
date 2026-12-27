import { defineConfig, type Plugin } from 'vite';
import deployment from './shared/deployment.json' with { type: 'json' };

/** What the checkout does today. It sells passes only once the hosted watcher has an address. */
const TILL: Record<string, string> = deployment.watcher
  ? {
      action: 'Buy a test pass',
      title: 'Buy a test pass with private ZEC',
      lead: 'Write your order, pay it from a Zcash testnet wallet, and the pass arrives at your BNB Chain address. Test ZEC is free.',
    }
  : {
      action: 'Preview a test pass',
      title: 'Preview an order for a test pass',
      lead: 'This is the checkout a buyer uses. Write an order to see what goes to the shop, and what BNB Chain can read.',
    };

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
