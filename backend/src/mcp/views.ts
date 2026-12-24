/**
 * Pure views of a person's Plan for MCP tools. They return only what an assistant needs to answer a question about
 * balances: names, amounts and dates. Email addresses, photo links and ids of other accounts stay out.
 */
import type { Plan, TransactionDirection, TransactionItem } from "../domain/types.js";

export type Money = { currency: string; amountMinor: number; formatted: string };

export function money(amountMinor: number, currency: string): Money {
  const formatted = `${currency} ${(amountMinor / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  return { currency, amountMinor, formatted };
}

/** Who owes whom, from the signed-in person's side. */
export type Standing = "they_owe_you" | "you_owe_them" | "settled";

const standingOf = (netMinor: number): Standing => (netMinor > 0 ? "they_owe_you" : netMinor < 0 ? "you_owe_them" : "settled");

const signed = (direction: TransactionDirection, amountMinor: number) => (direction === "incoming" ? amountMinor : -amountMinor);

/** What is still unpaid on an individual entry. */
const outstanding = (entry: TransactionItem) =>
  entry.status === "settled" ? 0 : Math.max(0, entry.amountMinor - (entry.settledAmountMinor ?? 0));

const openIndividual = (plan: Plan) => plan.transactions.filter((entry) => entry.source === "personal" && outstanding(entry) > 0);

/** Net individual balance per counterparty and currency. People who net to zero are left out. */
export function individualBalances(plan: Plan) {
  const nets = new Map<string, { person: string; currency: string; netMinor: number; openEntries: number }>();
  for (const entry of openIndividual(plan)) {
    const saved = plan.people.find((person) => person.id === entry.personId);
    const person = saved?.name ?? entry.counterparty ?? "Unknown";
    const key = `${(entry.personId ?? person).toLowerCase()}:${entry.currency}`;
    const net = nets.get(key) ?? { person, currency: entry.currency, netMinor: 0, openEntries: 0 };
    net.netMinor += signed(entry.direction, outstanding(entry));
    net.openEntries += 1;
    nets.set(key, net);
  }
  return Array.from(nets.values())
    .filter((net) => net.netMinor !== 0)
    .sort((a, b) => a.person.localeCompare(b.person))
    .map((net) => ({
      person: net.person,
      standing: standingOf(net.netMinor),
      balance: money(Math.abs(net.netMinor), net.currency),
      openEntries: net.openEntries,
    }));
}

export function balancesView(plan: Plan) {
  return {
    individual: individualBalances(plan),
    groups: plan.groups.map((group) => ({
      groupId: group.id,
      name: group.name,
      // For a group the balance is with the group as a whole, not with one person.
      standing: standingOf(group.balanceMinor),
      balance: money(Math.abs(group.balanceMinor), group.currency),
    })),
    groupTotals: plan.totals.map((total) => ({
      currency: total.currency,
      youOwe: money(total.oweMinor, total.currency),
      owedToYou: money(total.owedMinor, total.currency),
    })),
    paymentsWaitingForYourReview: plan.reviews.map((review) => ({
      from: review.debtor.name,
      amount: money(review.amountMinor, review.currency),
      group: plan.groups.find((group) => group.id === review.groupId)?.name ?? "Group",
    })),
  };
}

export function peopleView(plan: Plan) {
  const balances = individualBalances(plan);
  return {
    people: plan.people.map((person) => ({
      name: person.name,
      openBalances: balances
        .filter((entry) => entry.person === person.name)
        .map(({ standing, balance, openEntries }) => ({ standing, balance, openEntries })),
    })),
  };
}

export const RECENT_ENTRY_LIMIT = 10;

export function groupView(plan: Plan, groupId: string) {
  const group = plan.groups.find((item) => item.id === groupId);
  if (!group) return undefined;
  const entries = plan.transactions
    .filter((entry) => entry.groupId === group.id)
    .sort((a, b) => b.eventDate.localeCompare(a.eventDate));
  return {
    groupId: group.id,
    name: group.name,
    currency: group.currency,
    yourRole: group.role,
    members: group.members.map((member) => (member.id === plan.user.id ? `${member.name} (you)` : member.name)),
    standing: standingOf(group.balanceMinor),
    balance: money(Math.abs(group.balanceMinor), group.currency),
    // Each amount is the signed-in person's side of the entry (their share, or what others owe them), not its total.
    recentEntries: entries.slice(0, RECENT_ENTRY_LIMIT).map((entry) => ({
      title: entry.title,
      date: entry.eventDate,
      kind: entry.kind,
      yourSide: entry.direction === "incoming" ? ("owed_to_you" as const) : ("you_owe" as const),
      amount: money(entry.amountMinor, entry.currency),
    })),
    moreEntries: Math.max(0, entries.length - RECENT_ENTRY_LIMIT),
  };
}
