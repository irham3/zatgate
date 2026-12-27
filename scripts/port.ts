import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';

/** A port nothing else on this computer uses right now, so a rehearsal never meets another program. */
export async function freePort(): Promise<number> {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address() as AddressInfo;
  server.close();
  await once(server, 'close');
  return port;
}
