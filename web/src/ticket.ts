import { redact } from './motion.ts';
import { canRead, VIEWER_NOTE, type Field, type Viewer } from './viewers.ts';

const values: Record<Field, string> = {
  from: 'Your shielded address',
  amount: 'Set by the pass you pick',
  memo: 'Written when you preview the order',
  pass: 'Shown after you preview',
  owner: 'Shown after you preview',
  ref: 'Shown after you preview',
};
let viewer: Viewer = 'buyer';

const cell = (field: Field): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
  if (!found) throw new Error(`Missing ticket field ${field}`);
  return found;
};

function paint(field: Field, animated: boolean): void {
  const element = cell(field);
  const hidden = !canRead(field, viewer);
  const changed = element.classList.contains('redacted') !== hidden;
  element.classList.toggle('redacted', hidden);
  // The hidden value leaves the DOM, so the bar cannot be selected or read out.
  element.textContent = hidden ? 'Private' : values[field];
  if (animated && changed) redact(element, hidden);
}

export function setTicket(next: Partial<Record<Field, string>>): void {
  for (const [field, value] of Object.entries(next) as [Field, string][]) {
    values[field] = value;
    paint(field, false);
  }
}

export function startTicket(switcher: HTMLElement, note: HTMLElement): void {
  const show = (next: Viewer, animated: boolean): void => {
    viewer = next;
    note.textContent = VIEWER_NOTE[next];
    for (const field of Object.keys(values) as Field[]) paint(field, animated);
  };
  switcher.addEventListener('change', (event) => show((event.target as HTMLInputElement).value as Viewer, true));
  show('buyer', false);
}
