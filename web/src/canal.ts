import type { Canal, CanalOptions, View } from './scene.ts';

export const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const narrow = window.matchMedia('(max-width: 720px)');

/** Opaque water is Zcash, clear water is BNB Chain, and the chamber between them drains from one to the other. */
export const LOCK: CanalOptions = {
  pounds: [
    { x0: -14, x1: -4.6, hi: 3.1, lo: 3.1, bed: 1.0, clear: [0, 0] },
    { x0: -4.6, x1: 4.6, hi: 3.1, lo: 0.6, bed: -1.3, clear: [0, 1] },
    { x0: 4.6, x1: 14, hi: 0.6, lo: 0.6, bed: -1.3, clear: [1, 1] },
  ],
  style: { keeperAt: 0, landAt: 1.02, trees: 0.5 },
};

const fontsReady = (): Promise<unknown> => Promise.all(['40px Bevan', '700 16px "Atkinson Hyperlegible Next"', '16px "Atkinson Hyperlegible Mono"'].map((font) => document.fonts.load(font)));

async function logo(file: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = `/brand/partners/${file}`;
  await image.decode();
  return image;
}

/**
 * Draws a canal once its fonts, logos and code are in, and only while it is on screen.
 * Resolves to null when WebGL or a logo is missing; the page then keeps its painted still.
 */
export async function openCanal(canvas: HTMLCanvasElement, options: CanalOptions, measure: () => View, onDraw?: (canal: Canal) => void): Promise<Canal | null> {
  let canal: Canal;
  try {
    const [{ createCanal }, zcash, bnb] = await Promise.all([import('./scene.ts'), logo('zcash-logo.svg'), logo('bnb-chain-symbol.svg'), fontsReady()]);
    canal = createCanal(canvas, { zcash, bnb }, options);
  } catch {
    return null;
  }
  let seen = false;
  const start = performance.now();
  const paint = (): void => {
    canal.state.time = still ? 4 : (performance.now() - start) / 1000;
    canal.draw();
    onDraw?.(canal);
  };
  new IntersectionObserver((changes) => { seen = changes.at(-1)?.isIntersecting ?? false; }).observe(canvas);
  new ResizeObserver(() => {
    canal.resize(measure());
    paint();
  }).observe(canvas);
  canal.resize(measure());
  paint();
  canvas.classList.add('drawn');
  const loop = (): void => {
    if (seen && !document.hidden) paint();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return canal;
}
