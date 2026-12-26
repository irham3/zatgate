import { all, el } from './dom.ts';
import { animate, EASE, still } from './motion.ts';
import { canRead, VIEWER_NOTE, type Field, type Viewer } from './viewers.ts';

interface Row {
  field: Field;
  value: string;
  text: HTMLElement;
  shutter: HTMLElement;
  hidden: boolean;
}

function readRow(row: HTMLElement): Row {
  const text = row.querySelector<HTMLElement>('dd span');
  if (!text) throw new Error('Every line of the sheet needs a value');
  const shutter = Object.assign(document.createElement('div'), { className: 'shut', textContent: 'Hidden' });
  shutter.setAttribute('aria-hidden', 'true');
  text.after(shutter);
  return { field: row.dataset.field as Field, value: text.textContent, text, shutter, hidden: false };
}

/** The value leaves the page once the shutter covers it, so it cannot be selected or read out. */
function cover(row: Row, hidden: boolean, delay: number): void {
  if (row.hidden === hidden) return;
  row.hidden = hidden;
  row.shutter.setAttribute('aria-hidden', String(!hidden));
  if (!hidden) row.text.textContent = row.value;
  const slide = animate(row.shutter, { x: hidden ? '0%' : '-101%' }, { duration: still ? 0 : 0.5, delay: still ? 0 : delay, ease: EASE });
  void slide.then(() => {
    if (row.hidden) row.text.textContent = '';
  });
}

/** Wires the "What … can read" sheet. The returned function writes new values into it. */
export function startSheet(): (values: Partial<Record<Field, string>>) => void {
  const reader = el<HTMLSelectElement>('reader');
  const rows = all('[data-field]').map(readRow);
  const show = (): void => {
    const viewer = reader.value as Viewer;
    el('count').textContent = VIEWER_NOTE[viewer];
    rows.forEach((row, i) => cover(row, !canRead(row.field, viewer), i * 0.05));
  };
  reader.addEventListener('change', show);
  show();
  return (values) => {
    for (const row of rows) {
      row.value = values[row.field] ?? row.value;
      if (!row.hidden) row.text.textContent = row.value;
    }
  };
}
