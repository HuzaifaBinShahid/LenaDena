import { describe, expect, it } from "vitest";
import { isNearEnd, takeRows } from "./growingList";

describe("isNearEnd", () => {
  it("starts the next part before the scroll reaches the end", () => {
    expect(isNearEnd({ offset: 0, viewport: 800, content: 5000 })).toBe(false);
    expect(isNearEnd({ offset: 3000, viewport: 800, content: 5000 })).toBe(true);
    expect(isNearEnd({ offset: 0, viewport: 800, content: 600 })).toBe(true);
  });

  it("waits until the screen has been measured", () => {
    expect(isNearEnd({ offset: 0, viewport: 0, content: 600 })).toBe(false);
    expect(isNearEnd({ offset: 0, viewport: 800, content: 0 })).toBe(false);
  });
});

describe("takeRows", () => {
  const sections = [{ date: "2", items: [1, 2, 3] }, { date: "1", items: [4, 5] }];

  it("cuts inside a section and leaves later ones out", () => {
    expect(takeRows(sections, 2)).toEqual([{ date: "2", items: [1, 2] }]);
    expect(takeRows(sections, 3)).toEqual([sections[0]]);
    expect(takeRows(sections, 4)).toEqual([sections[0], { date: "1", items: [4] }]);
  });

  it("reuses whole sections, and shows everything within the limit", () => {
    const all = takeRows(sections, 20);
    expect(all).toEqual(sections);
    expect(all[0]).toBe(sections[0]);
    expect(takeRows([], 20)).toEqual([]);
  });
});
