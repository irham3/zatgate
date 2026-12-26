import { el } from './dom.ts';
import { openFilm, type Film } from './film.ts';
import oneCrate from './lock-film/hero.mp4';

/** The lock with a boat for each pass: one crate of ZEC for the day pass, a full deck for the event pass. */
export interface Boats extends Film {
  /** Shows the boat for this item, standing where `t` says. */
  choose: (itemId: number, t: number) => void;
}

export function openBoats(id: string): Boats {
  const root = el(id);
  const boats = [...root.children].map((child) => {
    const layer = child as HTMLElement;
    // The full deck has no film, only a still for each place. Without a video element the stills change on their own.
    return { layer, item: Number(layer.dataset.item), film: openFilm(layer, oneCrate) };
  });
  const [first] = boats;
  if (!first) throw new Error(`#${id} has no boat`);
  let current = first;
  return {
    rest: (t) => current.film.rest(t),
    play: (from, to, tick) => current.film.play(from, to, tick),
    load: () => current.film.load(),
    choose(itemId, t) {
      const next = boats.find(({ item }) => item === itemId) ?? current;
      if (next !== current) {
        // Stops the film that was running on the other boat.
        current.film.rest(t);
        current = next;
        for (const { layer } of boats) layer.classList.toggle('on', layer === current.layer);
        current.film.load();
      }
      current.film.rest(t);
    },
  };
}
