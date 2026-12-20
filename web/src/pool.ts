/**
 * The shielded pool behind the hero: rows of ciphertext that nobody can read.
 * A viewing key sweeps across and opens only the merchant's own note, the one
 * holding the order memo. Every other row stays scrambled.
 */
const HEX = '0123456789abcdef';
const CELL = 14;
const ROW = 28;
const BAND = 160;

const noise = (length: number): string => Array.from({ length }, () => HEX[Math.floor(Math.random() * 16)]).join('');

export function startPool(canvas: HTMLCanvasElement, memo: () => string): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  let rows: string[] = [];
  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;
  let visible = true;

  const draw = (time: number): void => {
    const columns = Math.ceil(width / CELL);
    // The top row sits above the headline, where an opened note stays readable.
    const own = 0;
    // The key crosses the hero about every nine seconds; at rest it sits on the ticket side.
    const key = still.matches ? width * 0.62 : ((time / 9000) % 1) * (width + BAND) - BAND;
    context.clearRect(0, 0, width, height);
    context.fillStyle = 'rgb(255 122 77 / 0.08)';
    context.fillRect(key, 0, BAND, height);
    context.fillStyle = 'rgb(255 122 77 / 0.7)';
    context.fillRect(key + BAND, 0, 1, height);
    const plain = memo().padEnd(columns, ' ');
    rows.forEach((row, index) => {
      for (let column = 0; column < columns; column++) {
        const x = column * CELL;
        const opened = index === own && x >= key && x < key + BAND;
        // Fainter on a phone, where the text sits right on top of the rows.
        context.fillStyle = opened ? '#f1ead6' : `rgb(241 234 214 / ${width < 640 ? 0.06 : 0.11})`;
        context.fillText((opened ? plain : row)[column] ?? ' ', x, index * ROW + 20);
      }
    });
  };

  const tick = (time: number): void => {
    // Ten frames a second is enough for a slow sweep and costs very little.
    if (time - last > 100) {
      last = time;
      const index = Math.floor(Math.random() * rows.length);
      rows[index] = noise(rows[index]?.length ?? 0);
      draw(time);
    }
    frame = requestAnimationFrame(tick);
  };

  const run = (): void => {
    cancelAnimationFrame(frame);
    if (visible && !still.matches) frame = requestAnimationFrame(tick);
    else draw(0);
  };

  const resize = (): void => {
    const ratio = Math.min(window.devicePixelRatio, 1.5);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.font = "400 13px 'Atkinson Hyperlegible Mono', monospace";
    rows = Array.from({ length: Math.ceil(height / ROW) }, () => noise(Math.ceil(width / CELL)));
    run();
  };

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    run();
  }).observe(canvas);
  still.addEventListener('change', run);
}

/** Bars drawn from the bytes of the memo hash, so each order prints its own code. */
export function barcode(hash: string): string {
  const bytes = hash.slice(2).match(/../g) ?? [];
  let x = 0;
  const bars = bytes.map((byte) => {
    const value = parseInt(byte, 16);
    const bar = `<rect x="${x}" width="${1 + (value % 4)}" height="32"/>`;
    x += 3 + (value % 4) + (value >> 6);
    return bar;
  });
  return `<svg viewBox="0 0 ${x} 32" preserveAspectRatio="none" aria-hidden="true">${bars.join('')}</svg>`;
}
