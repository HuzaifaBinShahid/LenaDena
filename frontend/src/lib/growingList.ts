// Long lists are drawn in parts: the first rows at once, more as the scroll gets close to the end.
// Pure rules; components/layout/NearEnd.tsx connects them to a scroll view.

export const ROWS_PER_PART = 20;
/** The first part is small, enough for the first screens, so opening a list is quick. */
export const FIRST_ROWS = 8;
/** How many screens before the end the next part starts, so it is ready when the scroll gets there. */
const SCREENS_AHEAD = 1.5;

export type ScrollPosition = { offset: number; viewport: number; content: number };

export function isNearEnd({ offset, viewport, content }: ScrollPosition): boolean {
  return viewport > 0 && content > 0 && content - (offset + viewport) <= viewport * SCREENS_AHEAD;
}

/** The first `limit` rows of a list that is split into sections; a section past the limit is left out whole. */
export function takeRows<S extends { items: readonly unknown[] }>(sections: readonly S[], limit: number): S[] {
  const taken: S[] = [];
  let left = limit;
  for (const section of sections) {
    if (left <= 0) break;
    taken.push(section.items.length <= left ? section : { ...section, items: section.items.slice(0, left) });
    left -= section.items.length;
  }
  return taken;
}
