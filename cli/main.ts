#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { COMMAND } from './name.ts';

const USAGE = `Usage: ${COMMAND} <command>

  check   read our real payments on both testnets, no key needed
  init    write .env with a new watcher key
  order   print the memo for a new order: order <item number> <address>
  watch   settle incoming ZEC on your contract, with the settings in .env

Testnet only. Guide: https://zatgate.pages.dev/docs.html`;

const COMMANDS: Record<string, () => Promise<unknown>> = {
  check: async () => (await import('./check.ts')).check(),
  init: async () => (await import('./init.ts')).init(),
  order: async () => (await import('./order.ts')).order(process.argv[3], process.argv[4]),
  watch: () => import('../watcher/main.ts'),
};

const name = process.argv[2] ?? 'help';
const command = COMMANDS[name];
if (!command) {
  console.log(USAGE);
  process.exitCode = ['help', '--help', '-h'].includes(name) ? 0 : 1;
} else {
  const settings = existsSync('.env');
  if (settings) process.loadEnvFile('.env');
  try {
    // The settings may also come from the environment, so only a run with neither is a mistake.
    if (name === 'watch' && !settings && !process.env.ZEC_UFVK) throw new Error(`This folder has no .env file. Run "${COMMAND} init" here first.`);
    await command();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
