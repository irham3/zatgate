export function el<T extends Element = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing #${id}`);
  return found as Element as T;
}

export const all = <T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] => [...root.querySelectorAll<T>(selector)];

export function write(element: Element, text: string): boolean {
  if (element.textContent === text) return false;
  element.textContent = text;
  return true;
}

export const shorten = (value: string, head = 6, tail = 4): string => `${value.slice(0, head)}…${value.slice(-tail)}`;

/** Copies the text of the element named in `data-copy`, or the text in `data-text`, and says so. */
export function wireCopyButtons(statusLine: HTMLElement): void {
  const answer = (label: Element, word: string, spoken: string): void => {
    label.textContent = word;
    statusLine.textContent = spoken;
    window.setTimeout(() => {
      label.textContent = 'Copy';
      statusLine.textContent = '';
    }, 1500);
  };
  document.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-copy], button[data-text]') : null;
    const label = button?.querySelector('span[aria-hidden]');
    if (!button || !label) return;
    const text = button.dataset.text ?? el(button.dataset.copy ?? '').textContent;
    navigator.clipboard.writeText(text).then(
      () => answer(label, 'Copied', 'Copied'),
      (error: unknown) => {
        console.warn('Copy', error);
        answer(label, 'Select it', 'Copy failed. Select the text instead.');
      },
    );
  });
}
