import { describe, expect, it } from "vitest";
import { shareUnchanged } from "./shareUnchanged";

const data = () => ({ user: { id: "me", name: "Me" }, rows: [{ id: "a", amount: 1 }, { id: "b", amount: 2 }], totals: [{ currency: "PKR", owe: 5 }] });

describe("shareUnchanged", () => {
  it("gives back the same object when nothing changed", () => {
    const before = data();
    expect(shareUnchanged(before, data())).toBe(before);
  });

  it("replaces only the item that changed", () => {
    const before = data();
    const after = data();
    after.rows[1]!.amount = 9;
    const shared = shareUnchanged(before, after);
    expect(shared).toEqual(after);
    expect(shared.rows).not.toBe(before.rows);
    expect(shared.rows[0]).toBe(before.rows[0]);
    expect(shared.totals).toBe(before.totals);
  });

  it("keeps the other rows when one is added in front, removed or moved", () => {
    const before = data();
    const added = shareUnchanged(before.rows, [{ id: "new", amount: 3 }, ...data().rows]);
    expect(added.map((row) => row.id)).toEqual(["new", "a", "b"]);
    expect(added[1]).toBe(before.rows[0]);
    const removed = shareUnchanged(before.rows, [data().rows[1]!]);
    expect(removed).toHaveLength(1);
    expect(removed[0]).toBe(before.rows[1]);
    const moved = shareUnchanged(before.rows, data().rows.reverse());
    expect(moved.map((row) => row.id)).toEqual(["b", "a"]);
  });

  it("notices a field that was added or removed", () => {
    expect(shareUnchanged<object>({ a: 1, note: "x" }, { a: 1 })).toEqual({ a: 1 });
    expect(shareUnchanged<object>({ a: 1 }, { a: 1, note: "x" })).toEqual({ a: 1, note: "x" });
    expect(shareUnchanged<object>({ a: 1, b: undefined }, { a: 1, c: undefined })).toEqual({ a: 1, c: undefined });
    expect(shareUnchanged<unknown>([1], { 0: 1 })).toEqual({ 0: 1 });
    expect(shareUnchanged<unknown>({ a: [] }, { a: null })).toEqual({ a: null });
  });
});
