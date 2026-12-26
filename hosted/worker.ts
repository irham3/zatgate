import { parseReport } from '../shared/till.ts';
import type { Env } from './till.ts';

export { Till } from './till.ts';

const MAX_BODY = 400;

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get('origin');
  const allowed = origin && env.ALLOWED_ORIGINS.split(',').includes(origin);
  return { vary: 'origin', 'cache-control': 'no-store', ...(allowed ? { 'access-control-allow-origin': origin } : {}) };
}

async function readReport(request: Request): Promise<ReturnType<typeof parseReport>> {
  if (Number(request.headers.get('content-length') ?? Infinity) > MAX_BODY) return null;
  try {
    return parseReport(await request.json());
  } catch {
    return null;
  }
}

export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env);
    const { pathname } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' } });
    }
    const till = env.TILL.getByName('till');
    if (route === 'GET /status') return Response.json(await till.getStatus(), { headers });
    if (route !== 'POST /payments') return Response.json({ error: 'Not found' }, { status: 404, headers });
    const report = await readReport(request);
    if (!report) return Response.json({ error: 'Send {"txid", "memo"}' }, { status: 400, headers });
    const result = await till.report(report, request.headers.get('cf-connecting-ip') ?? 'unknown');
    return Response.json(result, { status: result.state === 'limit' ? 429 : 200, headers });
  },
} satisfies ExportedHandler<Env>;
