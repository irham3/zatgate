/** A small seeded generator, so the same wall is poured on every visit. */
function seeded(seed: number): () => number {
  let value = seed;
  return () => ((value = (value * 16807) % 2147483647) - 1) / 2147483646;
}

function blotches(g: CanvasRenderingContext2D, size: number, random: () => number, count: number, [min, max]: [number, number], alpha: number): void {
  const wraps = [-size, 0, size];
  for (let i = 0; i < count; i++) {
    const x = random() * size;
    const y = random() * size;
    const radius = (min + random() * (max - min)) * size;
    const shade = random() > 0.5 ? 255 : 60;
    // Drawn again past each edge, so the texture tiles without a seam.
    for (const cx of wraps.map((offset) => x + offset)) {
      for (const cy of wraps.map((offset) => y + offset)) {
        if (cx + radius < 0 || cx - radius > size || cy + radius < 0 || cy - radius > size) continue;
        const spot = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
        spot.addColorStop(0, `rgba(${shade},${shade},${shade - 4},${alpha})`);
        spot.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
        g.fillStyle = spot;
        g.fillRect(cx - radius, cy - radius, 2 * radius, 2 * radius);
      }
    }
  }
}

function dot(g: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, radius, 0, 2 * Math.PI);
  g.fill();
}

/** The lines and tie holes left by the boards the concrete was poured against. */
function formwork(g: CanvasRenderingContext2D, size: number, random: () => number, joints: number): void {
  const board = size / joints;
  const line = size / 420;
  const cells = Array.from({ length: joints }, (_, i) => i);
  for (const i of cells) {
    for (const j of cells) {
      g.fillStyle = `rgba(${random() > 0.5 ? '255,255,250' : '70,72,70'},${random() * 0.09})`;
      g.fillRect(i * board, j * board, board, board);
    }
  }
  for (const i of cells) {
    g.fillStyle = 'rgba(52,54,52,.62)';
    g.fillRect(i * board, 0, line, size);
    g.fillRect(0, i * board, size, line);
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.fillRect(i * board + line, 0, 1.5, size);
    g.fillRect(0, i * board + line, size, 1.5);
    for (const j of cells) {
      for (const a of [0.16, 0.84]) for (const b of [0.2, 0.8]) dot(g, (i + a) * board, (j + b) * board, size / 330, 'rgba(58,60,58,.5)');
    }
  }
}

/** Poured concrete: soft blotches, fine grain and pinholes. */
export function concrete(size: number, joints: number, seed: number): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot draw a 2D canvas');
  const random = seeded(seed);
  g.fillStyle = '#c6c8c6';
  g.fillRect(0, 0, size, size);
  blotches(g, size, random, 60, [0.08, 0.26], 0.06);
  blotches(g, size, random, 240, [0.01, 0.05], 0.05);
  const pixels = g.getImageData(0, 0, size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const noise = (random() - 0.5) * 17;
    for (const channel of [i, i + 1, i + 2]) pixels.data[channel] = (pixels.data[channel] ?? 0) + noise;
  }
  g.putImageData(pixels, 0, 0);
  for (let i = 0; i < size / 5; i++) dot(g, random() * size, random() * size, 0.4 + random() * (size / 700), `rgba(60,60,56,${0.12 + random() * 0.25})`);
  if (joints) formwork(g, size, random, joints);
  return canvas;
}
