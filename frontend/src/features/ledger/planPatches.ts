// What a write the server has just confirmed changes in the plan, applied at once so a form can close without waiting
// for the whole plan to load again. The reload that follows is the truth and replaces all of this. Only facts the app
// already knows are applied; a group's balance depends on everybody's shares, so it is left for the reload.
// Pure functions: Vitest runs this file.
import type { CreatePersonalTransactionInput, Group, Member, Person, Plan, TransactionItem, UpdatePersonalTransactionInput } from "./types";
import { remainingAmountOf, settledAmountOf } from "./amounts";

function mapEntries(plan: Plan, change: (item: TransactionItem) => TransactionItem): Plan {
  return { ...plan, transactions: plan.transactions.map((item) => (item.source === "personal" ? change(item) : item)) };
}

function entryFields(input: CreatePersonalTransactionInput | UpdatePersonalTransactionInput) {
  return {
    title: input.title.trim(),
    eventDate: input.eventDate,
    amountMinor: input.amountMinor,
    currency: input.currency.toUpperCase(),
    direction: input.direction,
    kind: input.kind,
    counterparty: input.counterparty.trim(),
    ...(input.personId ? { personId: input.personId } : {}),
    ...(input.note?.trim() ? { note: input.note.trim() } : {}),
  };
}

/** A new individual balance. A repeated save answers with the same id, so it never shows twice. */
export function withNewEntry(plan: Plan, id: string, input: CreatePersonalTransactionInput, now: string): Plan {
  const entry: TransactionItem = {
    id,
    source: "personal",
    ...entryFields(input),
    ...(input.receiptUri ? { receiptUri: input.receiptUri } : {}),
    status: "open",
    settledAmountMinor: 0,
    canEdit: true,
    canDelete: true,
    createdAt: now,
  };
  return { ...plan, transactions: [entry, ...plan.transactions.filter((item) => item.id !== id)] };
}

/** An edited individual balance: what was paid stays; a cleared note or person link goes. */
export function withEditedEntry(plan: Plan, id: string, input: UpdatePersonalTransactionInput): Plan {
  return mapEntries(plan, (item) => {
    if (item.id !== id) return item;
    const { note: _note, personId: _person, receiptUri: oldReceipt, ...kept } = item;
    const receiptUri = input.receiptUri === undefined ? oldReceipt : input.receiptUri;
    return { ...kept, ...entryFields(input), ...(receiptUri ? { receiptUri } : {}) };
  });
}

/** Removes a deleted entry or group expense from the lists. */
export function withoutTransaction(plan: Plan, id: string): Plan {
  return { ...plan, transactions: plan.transactions.filter((item) => item.id !== id) };
}

/** A payment on individual balances. No amount pays everything still open, as on the server. */
export function withPayment(plan: Plan, ids: readonly string[], amountMinor: number | undefined, now: string): Plan {
  const paid = new Set(ids);
  return mapEntries(plan, (item) => {
    if (!paid.has(item.id) || item.status === "settled") return item;
    const total = settledAmountOf(item) + Math.min(amountMinor ?? Infinity, remainingAmountOf(item));
    return { ...item, settledAmountMinor: total, status: total >= item.amountMinor ? "settled" : "open", settledAt: now };
  });
}

/** A saved or changed person. Their history shows their current name. */
export function withPerson(plan: Plan, person: Person): Plan {
  const known = plan.people.some((item) => item.id === person.id);
  const people = known ? plan.people.map((item) => (item.id === person.id ? person : item)) : [...plan.people, person];
  return mapEntries({ ...plan, people }, (item) => (item.personId === person.id ? { ...item, counterparty: person.name } : item));
}

/** Their entries stay, unlinked. */
export function withoutPerson(plan: Plan, id: string): Plan {
  return mapEntries({ ...plan, people: plan.people.filter((person) => person.id !== id) }, (item) => {
    if (item.personId !== id) return item;
    const { personId: _person, ...rest } = item;
    return rest;
  });
}

export function withUser(plan: Plan, user: Member): Plan {
  return { ...plan, user: { ...user, ...(user.createdAt ?? plan.user.createdAt ? { createdAt: user.createdAt ?? plan.user.createdAt } : {}) } };
}

/** A group just created or joined. */
export function withGroup(plan: Plan, group: Group): Plan {
  return { ...plan, groups: [group, ...plan.groups.filter((item) => item.id !== group.id)] };
}

export function withGroupName(plan: Plan, id: string, name: string): Plan {
  return { ...plan, groups: plan.groups.map((group) => (group.id === id ? { ...group, name } : group)) };
}

/** A group the person left: it and its entries are gone. */
export function withoutGroup(plan: Plan, id: string): Plan {
  return { ...plan, groups: plan.groups.filter((group) => group.id !== id), transactions: plan.transactions.filter((item) => item.groupId !== id) };
}

/** A payment that was answered or settled no longer waits, on either side. */
export function withoutSettlement(plan: Plan, id: string): Plan {
  return { ...plan, reviews: plan.reviews.filter((item) => item.id !== id), claims: plan.claims.filter((item) => item.id !== id) };
}
