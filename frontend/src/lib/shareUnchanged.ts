type Bag = Record<string, unknown>;

const isBag = (value: unknown): value is Bag => typeof value === "object" && value !== null && !Array.isArray(value);
const idOf = (value: unknown) => (isBag(value) && typeof value.id === "string" ? value.id : undefined);

/**
 * `next`, but reusing every part of `previous` that is equal, down to single list items (matched by `id`, so a new
 * first row doesn't make every other row look changed). A reload that brings nothing new gives back `previous`
 * itself, so React has nothing to draw again. For plain JSON data only.
 */
export function shareUnchanged<T>(previous: T, next: T): T {
  return share(previous, next) as T;
}

function share(previous: unknown, next: unknown): unknown {
  if (Object.is(previous, next)) return previous;
  if (Array.isArray(previous) && Array.isArray(next)) {
    const byId = new Map(previous.map((item) => [idOf(item), item]));
    const items = next.map((item, index) => {
      const id = idOf(item);
      return share(id === undefined ? previous[index] : byId.get(id), item);
    });
    return items.length === previous.length && items.every((item, index) => Object.is(item, previous[index])) ? previous : items;
  }
  if (isBag(previous) && isBag(next)) {
    const keys = Object.keys(next);
    const result: Bag = {};
    for (const key of keys) result[key] = share(previous[key], next[key]);
    const same = keys.length === Object.keys(previous).length && keys.every((key) => key in previous && Object.is(result[key], previous[key]));
    return same ? previous : result;
  }
  return next;
}
