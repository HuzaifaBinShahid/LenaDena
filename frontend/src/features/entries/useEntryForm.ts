import { useEffect, useRef, useState } from "react";
import { isValidDate } from "@/components/ledger/DateField";
import { useConfirmedDelete } from "@/components/ledger/useConfirmedDelete";
import { useToast } from "@/components/ui/Toast";
import { useDictation } from "@/features/capture/useDictation";
import { useReceipt } from "@/features/capture/useReceipt";
import { minorToInput, personalAmountError, personalLocks } from "@/features/ledger/editRules";
import { useLedgerActions, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import type { TransactionDirection, TransactionKind } from "@/features/ledger/types";
import { goHome } from "@/features/navigation/goHome";
import { leaveForm } from "@/features/navigation/leaveForm";
import { findPersonByName, isHistoryPersonId, personNameError } from "@/features/people/people";
import { usePeopleList } from "@/features/people/usePeople";
import type { VoiceDraft } from "@/features/voice/grammar";
import { errorMessage } from "@/lib/api";
import { formatMoney, toMinorUnits, todayDate } from "@/lib/format";

type PersonalKind = Extract<TransactionKind, "expense" | "loan">;
type CompleteVoiceDraft = VoiceDraft & Required<Pick<VoiceDraft, "amountMinor" | "direction" | "counterparty" | "title">>;

/** Everything the individual balance form knows and does; the screen only draws it. With `editingId` it is filled in. */
export function useEntryForm({ openedFor, editingId }: { openedFor?: string | undefined; editingId?: string | undefined }) {
  const { plan } = useLedgerPlan();
  const { createPersonalTransaction, updatePersonalTransaction, deletePersonalTransaction } = useLedgerActions();
  const toast = useToast();
  const people = usePeopleList();
  const [kind, setKind] = useState<PersonalKind>("expense");
  const [direction, setDirection] = useState<TransactionDirection>("outgoing");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [counterparty, setCounterparty] = useState(() => people.find((person) => person.id === openedFor)?.name ?? "");
  const [eventDate, setEventDate] = useState(todayDate());
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const prefilled = useRef(Boolean(counterparty));
  const filledFor = useRef<string | undefined>(undefined);
  const { micFor } = useDictation<"title" | "note">((field, text) => (field === "title" ? setTitle(text) : setNote(text)));
  const receipt = useReceipt((found) => {
    if (found.amount) setAmount(found.amount);
    if (found.date) setEventDate(found.date);
    if (found.name) setTitle(found.name);
  });

  const amountMinor = toMinorUnits(amount);
  const entry = editingId ? plan.transactions.find((item) => item.id === editingId && item.source === "personal") : undefined;
  const locks = entry ? personalLocks(entry) : undefined;
  const currency = entry?.currency ?? plan.totals[0]?.currency ?? plan.groups[0]?.currency ?? "PKR";
  const amountError = locks ? personalAmountError(amountMinor, locks, currency) : amountMinor <= 0 ? "Enter an amount greater than zero." : undefined;
  const validDate = isValidDate(eventDate);
  // A saved person, or a name remembered from earlier entries (not yet saved; linked by name on save).
  const linked = findPersonByName(people, counterparty);
  const personName = linked?.name ?? counterparty.trim();
  const personError = personNameError(counterparty);
  const valid = Boolean(title.trim() && !amountError && validDate && !personError);
  const removal = useConfirmedDelete(async () => {
    if (!entry) return;
    await deletePersonalTransaction(entry.id);
    leaveForm();
    toast.success("Balance deleted", `${entry.title} is no longer on your balances.`);
  });

  // Editing: fill the form from the balance once it is in the plan (the plan may still be loading when this opens).
  useEffect(() => {
    if (!entry || filledFor.current === entry.id) return;
    filledFor.current = entry.id;
    prefilled.current = true;
    setKind(entry.kind === "loan" ? "loan" : "expense");
    setDirection(entry.direction);
    setTitle(entry.title);
    setAmount(minorToInput(entry.amountMinor));
    setCounterparty(entry.counterparty ?? "");
    setEventDate(entry.eventDate);
    setNote(entry.note ?? "");
    receipt.load(entry.receiptUri);
  }, [entry]);

  // Opened for a person before the plan arrived: choose them as soon as they show up.
  useEffect(() => {
    if (prefilled.current || !openedFor) return;
    const person = plan.people.find((item) => item.id === openedFor);
    if (!person) return;
    prefilled.current = true;
    setCounterparty((current) => current || person.name);
  }, [openedFor, plan.people]);

  const saveChanges = async () => {
    setSubmitted(true);
    if (!valid || !entry) return;
    setSaving(true);
    const photo = receipt.change();
    try {
      await updatePersonalTransaction(entry.id, {
        title: title.trim(),
        eventDate,
        amountMinor,
        currency,
        kind,
        direction,
        counterparty: personName,
        ...(linked && !isHistoryPersonId(linked.id) ? { personId: linked.id } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(photo !== undefined ? { receiptUri: photo } : {}),
      });
      leaveForm();
      toast.success("Balance updated", `${title.trim()} · ${formatMoney(amountMinor, currency)} with ${personName}.`);
    } catch (error) {
      toast.error("Couldn't save the changes", errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const save = async () => {
    if (editingId) {
      await saveChanges();
      return;
    }
    setSubmitted(true);
    if (!valid) return;
    setSaving(true);
    const isNewPerson = !linked;
    try {
      await createPersonalTransaction({
        title: title.trim(),
        eventDate,
        amountMinor,
        currency,
        kind,
        direction,
        counterparty: personName,
        // A saved person links by id; a new name is found or created by the API from `counterparty`.
        ...(linked && !isHistoryPersonId(linked.id) ? { personId: linked.id } : {}),
        ...(note.trim() ? { note: note.trim() } : {}),
        ...(receipt.local ? { receiptUri: receipt.local } : {}),
      });
      goHome();
      toast.success(
        direction === "outgoing" ? `You owe ${personName}` : `${personName} owes you`,
        `${formatMoney(amountMinor, currency)} for ${title.trim()} is now open on your home balance.${isNewPerson ? ` ${personName} is now in your people.` : ""}`,
      );
    } catch (error) {
      toast.error("Couldn't save the entry", errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const applyVoiceDraft = (draft: VoiceDraft) => {
    setKind(draft.kind);
    if (draft.direction) setDirection(draft.direction);
    if (draft.counterparty) setCounterparty(draft.counterparty);
    if (draft.amountMinor) setAmount(String(draft.amountMinor / 100));
    if (draft.title) setTitle(draft.title);
    setEventDate(draft.eventDate);
    toast.info("Voice details filled", "Review or change anything, then save the balance.");
  };

  const saveVoiceDraft = async (draft: CompleteVoiceDraft) => {
    const voiceLinked = findPersonByName(people, draft.counterparty);
    const voicePerson = voiceLinked?.name ?? draft.counterparty.trim();
    const isNewPerson = !voiceLinked;
    setSaving(true);
    try {
      await createPersonalTransaction({
        title: draft.title.trim(),
        eventDate: draft.eventDate,
        amountMinor: draft.amountMinor,
        currency: draft.currency,
        kind: draft.kind,
        direction: draft.direction,
        counterparty: voicePerson,
        ...(voiceLinked && !isHistoryPersonId(voiceLinked.id) ? { personId: voiceLinked.id } : {}),
      });
      goHome();
      toast.success(
        draft.direction === "outgoing" ? `You owe ${voicePerson}` : `${voicePerson} owes you`,
        `${formatMoney(draft.amountMinor, draft.currency)} for ${draft.title.trim()} is now open on your home balance.${isNewPerson ? ` ${voicePerson} is now in your people.` : ""}`,
      );
    } catch (error) {
      toast.error("Couldn't save the entry", errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return {
    entry,
    editingId,
    locks,
    currency,
    personName,
    values: { kind, direction, title, amount, amountMinor, counterparty, eventDate, note },
    errors: {
      person: submitted && personError ? (counterparty.trim() ? personError : "Add the person for this balance.") : undefined,
      title: submitted && !title.trim() ? "Add a short title." : undefined,
      amount: submitted ? amountError : undefined,
      date: submitted && !validDate ? "Choose a valid date." : undefined,
    },
    saving,
    receipt,
    removal,
    micFor,
    setKind,
    setDirection,
    setTitle,
    setAmount,
    setCounterparty,
    setEventDate,
    setNote,
    save,
    applyVoiceDraft,
    saveVoiceDraft,
  };
}

export type EntryForm = ReturnType<typeof useEntryForm>;
