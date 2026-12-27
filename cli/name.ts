/** What the reader types to start this program: the downloaded file is one Bun executable, the package runs in Node. */
export const COMMAND = process.versions.bun ? 'zatgate' : 'npx zatgate';
