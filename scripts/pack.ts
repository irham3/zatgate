// Builds release/zatgate-<version>.tgz and release/SHA256SUMS, the two files of a GitHub Release.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import root from '../package.json' with { type: 'json' };

const FOLDER = 'release/zatgate';
const run = (command: string, args: string[]): string => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

rmSync('release', { recursive: true, force: true });
run('npx', ['tsc', '-p', 'cli']);
cpSync('contracts/src/ZecPayable.sol', `${FOLDER}/contracts/ZecPayable.sol`);
for (const [from, to] of [['cli/README.md', 'README.md'], ['LICENSE', 'LICENSE']] as const) cpSync(from, `${FOLDER}/${to}`);

const manifest = {
  name: root.name,
  version: root.version,
  description: root.description,
  license: root.license,
  repository: 'github:irham3/zatgate',
  homepage: 'https://zatgate.pages.dev/docs.html',
  type: 'module',
  engines: root.engines,
  bin: { zatgate: 'cli/main.js' },
  exports: { '.': { types: './shared/index.d.ts', default: './shared/index.js' }, './contracts/*': './contracts/*' },
  dependencies: { '@ledgerhq/zcash-utils': root.dependencies['@ledgerhq/zcash-utils'], viem: root.dependencies.viem },
};
writeFileSync(`${FOLDER}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);

const file = `${root.name}-${root.version}.tgz`;
run('npm', ['pack', `./${FOLDER}`, '--pack-destination', 'release', '--silent']);
const sum = createHash('sha256').update(readFileSync(`release/${file}`)).digest('hex');
writeFileSync('release/SHA256SUMS', `${sum}  ${file}\n`);
console.log(`release/${file}\n${sum}`);
