import { describe, expect, it } from "vitest";
import type { CreatePersonalTransactionInput, Group, Person, Plan, Settlement, TransactionItem } from "./types";
import { withEditedEntry, withGroup, withGroupName, withNewEntry, withoutGroup, withoutPerson, withoutSettlement, withoutTransaction, withPayment, withPerson, withUser } from "./planPatches";
import { getOpenBalanceTotals } from "./selectors";

const NOW = "2026-12-24T10:00:00.000Z";
const ali: Person = { id: "ali", name: "Ali", createdAt: NOW };
const entry = (over: Partial<TransactionItem> = {}): TransactionItem => ({
  id: "e1", source: "personal", title: "Lunch", eventDate: "2026-12-20", amountMinor: 1000, currency: "PKR", direction: "incoming", kind: "expense",
  counterparty: "Ali", personId: "ali", status: "open", settledAmountMinor: 0, canEdit: true, canDelete: true, createdAt: "2026-12-20T10:00:00.000Z", ...over,
});
const group = (id: string): Group => ({ id, name: id, currency: "PKR", accent: "violet", members: [], balanceMinor: 0, role: "owner" });
const plan = (over: Partial<Plan> = {}): Plan => ({
  user: { id: "me", name: "Me", email: "me@example.com", createdAt: NOW }, totals: [], groups: [], reviews: [], claims: [], activity: [], transactions: [entry()], people: [ali], ...over,
});
const input: CreatePersonalTransactionInput = { title: " Taxi ", eventDate: "2026-12-24", amountMinor: 500, currency: "pkr", kind: "loan", direction: "outgoing", counterparty: "Ali", personId: "ali" };
const only = (value: Plan) => value.transactions[0]!;

describe("a new entry", () => {
  it("counts in the open balance at once", () => {
    const next = withNewEntry(plan(), "e2", input, NOW);
    expect(only(next)).toMatchObject({ id: "e2", title: "Taxi", currency: "PKR", status: "open", personId: "ali", canEdit: true });
    expect(getOpenBalanceTotals(next)).toEqual([{ currency: "PKR", owedMinor: 1000, oweMinor: 500 }]);
  });

  it("shows once when a repeated save answers with the same id", () => {
    const next = withNewEntry(withNewEntry(plan(), "e2", input, NOW), "e2", input, NOW);
    expect(next.transactions.map((item) => item.id)).toEqual(["e2", "e1"]);
  });
});

describe("a payment", () => {
  it("adds a part payment and keeps the rest open", () => {
    expect(only(withPayment(plan(), ["e1"], 400, NOW))).toMatchObject({ settledAmountMinor: 400, status: "open", settledAt: NOW });
  });

  it("settles when part payments reach the amount", () => {
    const next = withPayment(withPayment(plan(), ["e1"], 400, NOW), ["e1"], 600, NOW);
    expect(only(next)).toMatchObject({ settledAmountMinor: 1000, status: "settled" });
    expect(getOpenBalanceTotals(next)).toEqual([]);
  });

  it("pays everything still open without an amount, for every entry given and no other", () => {
    const start = plan({ transactions: [entry({ settledAmountMinor: 300 }), entry({ id: "e2" }), entry({ id: "e3" })] });
    const next = withPayment(start, ["e1", "e2"], undefined, NOW);
    expect(next.transactions.map((item) => [item.status, item.settledAmountMinor])).toEqual([["settled", 1000], ["settled", 1000], ["open", 0]]);
  });

  it("never touches a settled entry or a group row", () => {
    const start = plan({ transactions: [entry({ status: "settled", settledAmountMinor: 1000, settledAt: "before" }), entry({ id: "g", source: "group" })] });
    expect(withPayment(start, ["e1", "g"], 100, NOW).transactions).toEqual(start.transactions);
  });
});

describe("an edited entry", () => {
  const { personId: _person, ...unlinked } = input;

  it("keeps what was paid and drops a cleared note and link", () => {
    const next = only(withEditedEntry(plan({ transactions: [entry({ settledAmountMinor: 200, note: "old" })] }), "e1", unlinked));
    expect(next).toMatchObject({ title: "Taxi", amountMinor: 500, settledAmountMinor: 200, status: "open" });
    expect(next).not.toHaveProperty("note");
    expect(next).not.toHaveProperty("personId");
  });

  it("keeps, removes or replaces the photo", () => {
    const start = plan({ transactions: [entry({ receiptUri: "old.jpg" })] });
    expect(only(withEditedEntry(start, "e1", input)).receiptUri).toBe("old.jpg");
    expect(only(withEditedEntry(start, "e1", { ...input, receiptUri: null }))).not.toHaveProperty("receiptUri");
    expect(only(withEditedEntry(start, "e1", { ...input, receiptUri: "new.jpg" })).receiptUri).toBe("new.jpg");
  });
});

describe("people", () => {
  it("adds a new person, and renames their history with them", () => {
    expect(withPerson(plan({ people: [] }), ali).people).toEqual([ali]);
    const next = withPerson(plan(), { ...ali, name: "Ali Khan" });
    expect(next.people).toHaveLength(1);
    expect(only(next).counterparty).toBe("Ali Khan");
  });

  it("keeps a removed person's entries, unlinked", () => {
    const next = withoutPerson(plan(), "ali");
    expect(next.people).toEqual([]);
    expect(only(next).counterparty).toBe("Ali");
    expect(only(next)).not.toHaveProperty("personId");
  });
});

describe("groups, payments and the profile", () => {
  it("adds a joined group once, renames it, and removes it with its entries", () => {
    const joined = withGroup(withGroup(plan(), group("trip")), group("trip"));
    expect(joined.groups).toHaveLength(1);
    expect(withGroupName(joined, "trip", "Hunza").groups[0]?.name).toBe("Hunza");
    const left = withoutGroup({ ...joined, transactions: [entry(), entry({ id: "g", source: "group", groupId: "trip" })] }, "trip");
    expect(left.groups).toEqual([]);
    expect(left.transactions.map((item) => item.id)).toEqual(["e1"]);
  });

  it("removes an answered payment and a deleted expense", () => {
    const waiting = { id: "s1" } as Settlement;
    expect(withoutSettlement(plan({ reviews: [waiting], claims: [waiting] }), "s1")).toMatchObject({ reviews: [], claims: [] });
    expect(withoutTransaction(plan(), "e1").transactions).toEqual([]);
  });

  it("keeps when the account was made if the answer leaves it out", () => {
    expect(withUser(plan(), { id: "me", name: "New", email: "me@example.com" }).user).toMatchObject({ name: "New", createdAt: NOW });
  });
});
