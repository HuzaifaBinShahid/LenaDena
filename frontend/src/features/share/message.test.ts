import { describe, expect, it } from "vitest";
import type { TransactionItem } from "../ledger/types";
import { buildEntryShareMessage, buildStatementShareMessage, entryShareTitle, shareDate, statementShareTitle } from "./message";

function entry(overrides: Partial<TransactionItem> = {}): TransactionItem {
  return {
    id: "e1",
    source: "personal",
    title: "Coffee money",
    eventDate: "2026-09-13",
    amountMinor: 185000,
    currency: "PKR",
    direction: "outgoing",
    kind: "expense",
    counterparty: "Ali Raza",
    status: "open",
    settledAmountMinor: 0,
    createdAt: "2026-09-13T08:20:00.000Z",
    ...overrides,
  };
}

const ali = { id: "p1", name: "Ali Raza", createdAt: "2026-09-08T17:45:00.000Z" };
// Noon UTC is the same calendar day in every time zone from UTC-11 to UTC+11.
const NOW = new Date("2026-11-10T12:00:00.000Z");

describe("share dates", () => {
  it("always formats in English", () => {
    expect(shareDate("2026-09-13")).toBe("13 Sep 2026");
    expect(shareDate("2026-01-05")).toBe("5 Jan 2026");
    expect(shareDate("not a date")).toBe("not a date");
  });
});

describe("entry message", () => {
  it("says who owes whom, formatted for WhatsApp", () => {
    expect(buildEntryShareMessage({ entry: entry() })).toBe(
      ["💸 *Coffee money*", "_13 Sep 2026 · Expense_", "", "> *I owe you Rs 1,850*", "", "_Sent via Fairvault_"].join("\n"),
    );
  });

  it("flips the voice when the other person owes you", () => {
    const message = buildEntryShareMessage({ entry: entry({ direction: "incoming", kind: "loan", title: "Camera loan" }) });
    expect(message).toContain("🤝 *Camera loan*");
    expect(message).toContain("> *You owe me Rs 1,850*");
    expect(message).toContain("· Loan_");
  });

  it("shows what was paid and what is left on a part-paid entry", () => {
    const message = buildEntryShareMessage({ entry: entry({ settledAmountMinor: 50000 }) });
    expect(message).toContain("> *I owe you Rs 1,350*\n> Rs 500 of Rs 1,850 paid");
  });

  it("says settled and omits who-owes", () => {
    const message = buildEntryShareMessage({ entry: entry({ status: "settled", settledAmountMinor: 185000 }) });
    expect(message).toContain("> *Settled in full* · Rs 1,850");
    expect(message).not.toContain("owe you");
  });

  it("includes a note", () => {
    expect(buildEntryShareMessage({ entry: entry({ note: "  Back on the 15th  " }) })).toContain("\n\nBack on the 15th\n\n");
  });

  it("keeps a typed title from breaking the bold", () => {
    expect(buildEntryShareMessage({ entry: entry({ title: " Tea *and*\n`cake` " }) })).toContain("💸 *Tea and cake*");
  });

  it("titles the share sheet", () => {
    expect(entryShareTitle({ entry: entry() })).toBe("Coffee money · Rs 1,850 with Ali");
  });
});

describe("statement message", () => {
  const entries = [
    entry({ id: "a", title: "Camera rental", eventDate: "2026-11-08", amountMinor: 450000, direction: "incoming", kind: "loan" }),
    entry({ id: "b", title: "Coffee money", eventDate: "2026-09-13", amountMinor: 185000, settledAmountMinor: 50000 }),
    entry({ id: "c", title: "Camera loan", eventDate: "2026-09-08", amountMinor: 1200000, direction: "incoming", kind: "loan", status: "settled", settledAmountMinor: 1200000 }),
  ];

  it("leads with where you stand, then open entries, and counts the settled ones", () => {
    // 4,500 owed to you minus 1,350 you owe = 3,150 net, they owe you.
    expect(buildStatementShareMessage({ person: ali, entries, now: NOW })).toBe(
      [
        "📊 *Statement* · 10 Nov 2026",
        "",
        "> *You owe me Rs 3,150*",
        "",
        "- Camera rental · you owe *Rs 4,500*",
        "- Coffee money · I owe *Rs 1,350*",
        "",
        "_1 settled · Sent via Fairvault_",
      ].join("\n"),
    );
  });

  it("lists newest open entries first", () => {
    const message = buildStatementShareMessage({ person: ali, entries, now: NOW });
    expect(message.indexOf("Camera rental")).toBeLessThan(message.indexOf("Coffee money"));
  });

  it("says all square when nothing is open", () => {
    const message = buildStatementShareMessage({ person: ali, entries: [entries[2]!], now: NOW });
    expect(message).toContain("> *All square. Nothing is open.*");
    expect(message).not.toContain("\n- ");
  });

  it("says so when there are no entries yet", () => {
    expect(buildStatementShareMessage({ person: ali, entries: [], now: NOW })).toContain("Nothing tracked yet.");
  });

  it("gives every currency its own line", () => {
    const message = buildStatementShareMessage({
      person: ali,
      entries: [entry({ id: "u", currency: "USD", amountMinor: 2500, direction: "incoming" }), entry({ id: "p", amountMinor: 100000 })],
      now: NOW,
    });
    expect(message).toContain("> *You owe me US$25*");
    expect(message).toContain("> *I owe you Rs 1,000*");
  });

  it("caps long lists and says how many were left out", () => {
    const many = Array.from({ length: 30 }, (_, index) => entry({ id: `o${index}`, title: `Open ${index}`, eventDate: "2026-10-01", amountMinor: 1000 }));
    const old = Array.from({ length: 12 }, (_, index) => entry({ id: `s${index}`, title: `Done ${index}`, status: "settled", settledAmountMinor: 1000, amountMinor: 1000 }));
    const message = buildStatementShareMessage({ person: ali, entries: [...many, ...old], now: NOW });
    expect(message).toContain("…and 10 more open entries");
    expect(message).toContain("_12 settled · Sent via Fairvault_");
  });

  it("titles the share sheet", () => {
    expect(statementShareTitle({ person: ali, now: NOW })).toBe("Statement with Ali · 10 Nov 2026");
  });
});
