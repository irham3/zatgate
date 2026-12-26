interface Window {
  count: number;
  ends: number;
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
    return take(`visitor ${visitor}`, perVisitor, now) && take('everyone', total, now);
  };
}
