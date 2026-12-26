interface Window {
  count: number;
  ends: number;
}

/** One IPv6 customer holds a whole /64, so its addresses count as one visitor. */
export function visitorKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return mapped;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const groups = head ? head.split(':') : [];
  const after = tail ? tail.split(':') : [];
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - groups.length - after.length);
  const all = [...groups, ...Array<string>(zeros).fill('0'), ...after];
  return `${all.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}

/** Counts calls per visitor and for everyone together. Kept in memory only, so no address is ever stored. */
export function createLimiter({ perVisitor, total, windowMs }: { perVisitor: number; total: number; windowMs: number }) {
  const windows = new Map<string, Window>();

  const take = (key: string, limit: number, now: number): boolean => {
    let window = windows.get(key);
    if (!window || window.ends <= now) {
      window = { count: 0, ends: now + windowMs };
      windows.set(key, window);
    }
    return ++window.count <= limit;
  };

  return (visitor: string, now = Date.now()): boolean => {
    for (const [key, { ends }] of windows) if (ends <= now) windows.delete(key);
    return take(`visitor ${visitorKey(visitor)}`, perVisitor, now) && take('everyone', total, now);
  };
}
