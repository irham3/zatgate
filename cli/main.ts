#!/usr/bin/env node
import { existsSync } from 'node:fs';

const USAGE = `Usage: npx zatgate <command>

  check   read our real payments on both testnets, no key needed
  init    write .env with a new watcher key
  watch   settle incoming ZEC on your contract, with the settings in .env

Testnet only. Guide: https://zatgate.pages.dev/docs.html`;

const COMMANDS: Record<string, () => Promise<unknown>> = {
  check: async () => (await import('./check.ts')).check(),
  init: async () => (await import('./init.ts')).init(),
  watch: () => import('../watcher/main.ts'),
};

const command = COMMANDS[process.argv[2] ?? ''];
if (!command) {
  console.log(USAGE);
  process.exitCode = process.argv[2] ? 1 : 0;
} else {
  if (existsSync('.env')) process.loadEnvFile('.env');
  try {
    await command();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
