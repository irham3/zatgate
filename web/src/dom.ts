export function el<T extends Element = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as Element as T;
}

/** The header sits on the sky until the page moves under it. */
export function wireHeader(): void {
  const header = document.querySelector('.top');
  const update = (): void => void header?.classList.toggle('moved', window.scrollY > 20);
  window.addEventListener('scroll', update, { passive: true });
  update();
}

/** Copies the text of the element named in `data-copy`, and says so. */
export function wireCopyButtons(statusLine: HTMLElement): void {
  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-copy]') : null;
    const label = button?.querySelector('span[aria-hidden]');
    if (!button || !label) return;
    navigator.clipboard.writeText(el(button.dataset.copy ?? '').textContent ?? '').then(
      () => {
        label.textContent = 'Copied';
        statusLine.textContent = 'Copied';
        window.setTimeout(() => {
          label.textContent = 'Copy';
          statusLine.textContent = '';
        }, 1500);
      },
      () => (statusLine.textContent = 'Copy failed. Select the text instead.'),
    );
  });
}
