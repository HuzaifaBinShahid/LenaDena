import { useEffect, useMemo, useState } from "react";
import { isValidDate } from "@/components/ledger/DateField";
import { useConfirmedDelete } from "@/components/ledger/useConfirmedDelete";
import { useToast } from "@/components/ui/Toast";
import { useDictation } from "@/features/capture/useDictation";
import { useReceipt } from "@/features/capture/useReceipt";
import { stepRank, type FormStep } from "@/features/expenses/steps";
import { allocationsFromShares, minorToInput } from "@/features/ledger/editRules";
import { useLedgerActions, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { calculateShares } from "@/features/ledger/split";
import type { ExpenseDetail, SplitMethod } from "@/features/ledger/types";
import { goHome } from "@/features/navigation/goHome";
import { leaveForm } from "@/features/navigation/leaveForm";
import { errorMessage } from "@/lib/api";
import { formatMoney, plural, toMinorUnits, todayDate } from "@/lib/format";

type ExpenseFormOptions = { groupId?: string | undefined; receiptUri?: string | undefined; editingId?: string | undefined };

/** Everything the expense form knows and does; the steps only draw it. With `editingId` it loads that expense first. */
export function useExpenseForm({ groupId: openedGroupId, receiptUri, editingId }: ExpenseFormOptions) {
  const { plan } = useLedgerPlan();
  const { createExpense, getExpense, updateExpense, deleteExpense } = useLedgerActions();
  const toast = useToast();
  const [step, setStep] = useState<FormStep>("details");
  const [groupId, setGroupId] = useState(openedGroupId ?? plan.groups[0]?.id ?? "");
  // Editing never falls back to another group: the expense belongs to exactly one.
  const group = plan.groups.find((item) => item.id === groupId) ?? (editingId ? undefined : plan.groups[0]);
  const [eventName, setEventName] = useState("");
  const [eventDate, setEventDate] = useState(todayDate());
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [method, setMethod] = useState<SplitMethod>("equal");
  const [detail, setDetail] = useState<ExpenseDetail>();
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [loadError, setLoadError] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>(group?.members.map((member) => member.id) ?? []);
  const [allocations, setAllocations] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const { micFor } = useDictation<"event" | "note">((field, text) => (field === "event" ? setEventName(text) : setNote(text)));
  const receipt = useReceipt((found) => {
    if (found.amount) setAmount(found.amount);
    if (found.date) setEventDate(found.date);
    if (found.name) setEventName(found.name);
  }, receiptUri);
  const removal = useConfirmedDelete(async () => {
    if (!editingId) return;
    await deleteExpense(editingId);
    leaveForm();
    toast.success("Expense deleted", `${detail?.eventName ?? "The expense"} is gone and everyone's balances are updated.`);
  });

  const amountMinor = toMinorUnits(amount);
  const participants = group?.members.filter((member) => selectedIds.includes(member.id)) ?? [];
  const validDate = isValidDate(eventDate);

  const shares = useMemo(
    () => calculateShares(amountMinor, participants.map((member) => member.id), method, allocations),
    [allocations, amountMinor, method, participants],
  );
  const allocatedMinor = shares.reduce((sum, share) => sum + share.amountMinor, 0);
  const percentageTotal = method === "percentage" ? shares.reduce((sum, share) => sum + (share.percentageBasisPoints ?? 0), 0) : 10000;
  const nonNegativeAllocation = shares.every((share) => share.amountMinor >= 0 && (share.percentageBasisPoints ?? 0) >= 0);
  const validAllocation = method === "equal" || (allocatedMinor === amountMinor && percentageTotal === 10000 && nonNegativeAllocation);
  const detailsValid = Boolean(group && eventName.trim() && validDate && amountMinor > 0);
  const splitValid = participants.length > 0 && validAllocation;
  const splitWith = plural(participants.length, "person", "people");

  useEffect(() => {
    if (receiptUri) void receipt.scan(receiptUri);
  }, [receiptUri]);

  // Editing: fetch the expense in full and fill every step from it.
  useEffect(() => {
    if (!editingId) return;
    let cancelled = false;
    setLoadState("loading");
    getExpense(editingId)
      .then((saved) => {
        if (cancelled) return;
        setDetail(saved);
        setGroupId(saved.groupId);
        setEventName(saved.eventName);
        setEventDate(saved.eventDate);
        setAmount(minorToInput(saved.amountMinor));
        setNote(saved.note ?? "");
        setMethod(saved.splitMethod);
        setSelectedIds(saved.shares.map((share) => share.memberId));
        setAllocations(allocationsFromShares(saved.splitMethod, saved.shares));
        receipt.load(saved.receiptUrl);
        setLoadState("ready");
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(errorMessage(error));
        setLoadState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [editingId, getExpense]);

  const chooseGroup = (id: string) => {
    setGroupId(id);
    setSelectedIds(plan.groups.find((item) => item.id === id)?.members.map((member) => member.id) ?? []);
  };

  const toggleMember = (id: string) => setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  const allocate = (id: string, value: string) => setAllocations((current) => ({ ...current, [id]: value }));

  const goToStep = (next: FormStep) => {
    if (stepRank[next] <= stepRank[step]) {
      setStep(next);
      return;
    }
    setSubmitted(true);
    if (!detailsValid) {
      setStep("details");
      return;
    }
    if (next === "finish" && !splitValid) {
      setStep("split");
      return;
    }
    setStep(next);
  };

  const save = async () => {
    setSubmitted(true);
    if (!detailsValid) {
      setStep("details");
      return;
    }
    if (!splitValid || !group) {
      setStep("split");
      return;
    }
    setSaving(true);
    if (editingId) {
      const photo = receipt.change();
      try {
        await updateExpense(editingId, {
          eventName: eventName.trim(),
          eventDate,
          ...(note.trim() ? { note: note.trim() } : {}),
          amountMinor,
          splitMethod: method,
          shares,
          ...(photo !== undefined ? { receiptUri: photo } : {}),
        });
        leaveForm();
        toast.success("Expense updated", `${eventName.trim()} · ${formatMoney(amountMinor, group.currency)} split with ${splitWith}.`);
      } catch (error) {
        toast.error("Couldn't save the changes", errorMessage(error));
      } finally {
        setSaving(false);
      }
      return;
    }
    try {
      await createExpense({
        groupId: group.id,
        eventName: eventName.trim(),
        eventDate,
        note: note.trim() || undefined,
        amountMinor,
        paidByMemberId: plan.user.id,
        splitMethod: method,
        shares,
        receiptUri: receipt.local,
      });
      goHome();
      toast.success("Expense saved", `${eventName.trim()} · ${formatMoney(amountMinor, group.currency)} split with ${splitWith}.`);
    } catch (error) {
      toast.error("Couldn't save the expense", errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return {
    editingId,
    detail,
    loadState,
    loadError,
    group,
    groupId,
    step,
    values: { eventName, eventDate, amount, amountMinor, note, method, allocations, selectedIds },
    participants,
    shares,
    splitWith,
    errors: {
      event: submitted && !eventName.trim() ? "Event name is required." : undefined,
      date: submitted && !validDate ? "Choose a valid date." : undefined,
      amount: submitted && amountMinor <= 0 ? "Enter an amount greater than zero." : undefined,
      people: submitted && !participants.length ? "Choose at least one person." : undefined,
      allocation: submitted && !validAllocation ? method === "exact" ? "Amounts must equal the total." : "Percentages must equal 100%." : undefined,
    },
    saving,
    receipt,
    removal,
    micFor,
    setEventName,
    setEventDate,
    setAmount,
    setNote,
    setMethod,
    chooseGroup,
    toggleMember,
    allocate,
    setStep,
    goToStep,
    save,
  };
}

export type ExpenseForm = ReturnType<typeof useExpenseForm>;
