// The messages the share sheet sends for one entry or a whole account with a person. Pure (Vitest runs it): no
// react-native. Written in the account owner's voice, speaking to the other person ("You owe me", "I owe you"), and
// formatted for WhatsApp (*bold*, _italic_, > quote, lists): short, with one emoji in the heading while staying readable as plain text in email or SMS.
import { firstName, formatMoney as formatAppMoney } from "../../lib/format";
import { remainingAmountOf, settledAmountOf } from "../ledger/amounts";
import type { Person, TransactionItem } from "../ledger/types";
import { summarizePerson } from "../people/people";

/** The app's amount ("Rs 1,850") with a normal space: the no-break space inside it pastes oddly into other apps. */
function formatMoney(minor: number, currency: string): string {
  return formatAppMoney(minor, currency).replace(/\u00a0/g, " ");
}

const SIGNATURE = "_Sent via Fairvault_";
/** A statement lists at most this many open entries; the rest, and the settled ones, are only counted. */
const MAX_OPEN_LINES = 20;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** Day, month and year of a YYYY-MM-DD date, or of a timestamp in the phone's own time zone. Undefined when it does not parse. */
function dayParts(value: string): { day: number; month: number; year: number } | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) return { year: Number(match[1]), month: Number(match[2]) - 1, day: Number(match[3]) };
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return { year: date.getFullYear(), month: date.getMonth(), day: date.getDate() };
}

/**
 * "13 Sep 2026", with a fixed English month table: Intl abbreviates September as "Sep" or "Sept" depending on the
 * phone, and a message should read the same wherever it is opened.
 */
export function shareDate(value: string): string {
  const parts = dayParts(value);
  return parts && MONTHS[parts.month] ? `${parts.day} ${MONTHS[parts.month]} ${parts.year}` : value;
}

/** "13 Sep", for lines where the year is obvious from the heading. */
function shortDay(value: string): string {
  const parts = dayParts(value);
  return parts && MONTHS[parts.month] ? `${parts.day} ${MONTHS[parts.month]}` : value;
}

/**
 * Text a person typed, made safe to put inside WhatsApp formatting: one line, without the characters that would end
 * the bold early. Inside an italic line the underscore goes too.
 */
function inline(value: string, italic = false): string {
  return value.replace(italic ? /[*~`_]/g : /[*~`]/g, "").replace(/\s+/g, " ").trim();
}

/** Who owes whom, in the owner's voice. `incoming` means the other person owes the owner. */
function whoOwes(incoming: boolean, amount: string): string {
  return incoming ? `*You owe me ${amount}*` : `*I owe you ${amount}*`;
}

export type EntryShareInput = {
  entry: TransactionItem;
  /** Who the message is for; the entry's counterparty when omitted. */
  personName?: string | undefined;
};

/** Titles the share sheet (the subject line on email targets). */
export function entryShareTitle({ entry, personName }: EntryShareInput): string {
  const who = firstName(personName ?? entry.counterparty ?? "");
  return who ? `${entry.title} · ${formatMoney(entry.amountMinor, entry.currency)} with ${who}` : `${entry.title} · ${formatMoney(entry.amountMinor, entry.currency)}`;
}

/**
 * One entry, e.g.
 *
 *   💸 *Coffee money*
 *   _13 Sep 2026 · Expense_
 *
 *   > *I owe you Rs 1,350*
 *   > Rs 500 of Rs 1,850 paid        (only once something has been paid)
 *
 *   _Sent via Fairvault_
 */
export function buildEntryShareMessage({ entry }: Pick<EntryShareInput, "entry">): string {
  const total = formatMoney(entry.amountMinor, entry.currency);
  const paid = settledAmountOf(entry);
  const remaining = remainingAmountOf(entry);
  const open = entry.status !== "settled" && remaining > 0;
  const loan = entry.kind === "loan";

  const lines: string[] = [`${loan ? "🤝" : "💸"} *${inline(entry.title)}*`, `_${shareDate(entry.eventDate)} · ${loan ? "Loan" : "Expense"}_`, ""];
  if (open) {
    lines.push(`> ${whoOwes(entry.direction === "incoming", formatMoney(remaining, entry.currency))}`);
    if (paid > 0) lines.push(`> ${formatMoney(paid, entry.currency)} of ${total} paid`);
  } else {
    lines.push(`> *Settled in full* · ${total}`);
  }
  const note = entry.note?.trim();
  if (note) lines.push("", note);
  lines.push("", SIGNATURE);
  return lines.join("\n");
}

export type StatementShareInput = {
  person: Pick<Person, "id" | "name"> & Partial<Person>;
  /** Every entry with them (open and settled), in any order. */
  entries: readonly TransactionItem[];
  /** The "as of" date; today when omitted. */
  now?: Date | undefined;
};

function asOf(now: Date | undefined): string {
  return shareDate((now ?? new Date()).toISOString());
}

export function statementShareTitle({ person, now }: Pick<StatementShareInput, "person" | "now">): string {
  return `Statement with ${firstName(person.name) || person.name} · ${asOf(now)}`;
}

/**
 * The whole account with one person: where you stand per currency, then every open entry. Settled ones are counted.
 *
 *   📊 *Statement* · 10 Nov 2026
 *
 *   > *You owe me Rs 3,150*
 *
 *   - Camera rental · you owe *Rs 4,500*
 *   - Coffee money · I owe *Rs 1,350*
 *
 *   _1 settled · Sent via Fairvault_
 */
export function buildStatementShareMessage({ person, entries, now }: StatementShareInput): string {
  const sorted = [...entries].sort((left, right) => right.eventDate.localeCompare(left.eventDate) || right.createdAt.localeCompare(left.createdAt));
  const open = sorted.filter((entry) => entry.status !== "settled" && remainingAmountOf(entry) > 0);
  const settled = sorted.length - open.length;
  const summary = summarizePerson({ id: person.id, name: person.name, createdAt: person.createdAt ?? "" }, entries);

  const lines: string[] = [`📊 *Statement* · ${asOf(now)}`, ""];
  const standing = summary.balances.filter((balance) => balance.netMinor !== 0);
  if (standing.length === 0) {
    lines.push(entries.length === 0 ? "> Nothing tracked yet." : "> *All square. Nothing is open.*");
  } else {
    for (const balance of standing) {
      lines.push(`> ${whoOwes(balance.netMinor > 0, formatMoney(Math.abs(balance.netMinor), balance.currency))}`);
    }
  }

  if (open.length > 0) {
    lines.push("");
    for (const entry of open.slice(0, MAX_OPEN_LINES)) {
      const who = entry.direction === "incoming" ? "you owe" : "I owe";
      lines.push(`- ${inline(entry.title)} · ${who} *${formatMoney(remainingAmountOf(entry), entry.currency)}*`);
    }
    if (open.length > MAX_OPEN_LINES) lines.push(`…and ${open.length - MAX_OPEN_LINES} more open entries`);
  }

  lines.push("", settled > 0 ? `_${settled} settled · Sent via Fairvault_` : SIGNATURE);
  return lines.join("\n");
}
