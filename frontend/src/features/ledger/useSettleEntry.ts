import { useCallback, useRef, useState } from "react";
import type { SettleEntryModalProps, SettleMode } from "@/components/ui/SettleEntryModal";
import { useToast } from "@/components/ui/Toast";
import { remainingAmountOf, settledAmountOf } from "@/features/ledger/amounts";
import { useLedgerActions } from "@/features/ledger/LedgerProvider";
import type { TransactionItem } from "@/features/ledger/types";
import { errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/format";

type SettleCopy = {
  /** Who it is with, for "Rs 200 is still open with …". */
  nameOf: (item: TransactionItem) => string;
  /** The line under "Marked as settled". */
  settledText: (item: TransactionItem) => string;
};

/**
 * Settles individual entries from a list: "Mark settled" on a row, or an amount typed in `SettleEntryModal` (spread
 * `modal` on it, open it with `choose`). One at a time: a press while one is being saved is ignored.
 */
export function useSettleEntry(copy: SettleCopy) {
  const { settlePersonalTransaction } = useLedgerActions();
  const toast = useToast();
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [mode, setMode] = useState<SettleMode | null>(null);
  const [target, choose] = useState<TransactionItem | null>(null);
  const busy = useRef(false);
  const latestCopy = useRef(copy);
  latestCopy.current = copy;

  // One path for both buttons: no amount settles everything still open, an amount records a part payment.
  const settle = useCallback((item: TransactionItem, amountMinor?: number) => {
    if (busy.current) return;
    busy.current = true;
    const { nameOf, settledText } = latestCopy.current;
    const left = amountMinor === undefined ? 0 : Math.max(0, remainingAmountOf(item) - amountMinor);
    setSettlingId(item.id);
    setMode(amountMinor === undefined ? "full" : "partial");
    void settlePersonalTransaction(item.id, amountMinor)
      .then(() => {
        choose(null);
        if (left > 0) {
          toast.success("Partial payment saved", `${formatMoney(amountMinor ?? 0, item.currency)} recorded. ${formatMoney(left, item.currency)} is still open with ${nameOf(item)}.`);
        } else {
          toast.success("Marked as settled", settledText(item));
        }
      })
      .catch((error: unknown) => toast.error("Couldn't settle the entry", errorMessage(error)))
      .finally(() => {
        busy.current = false;
        setSettlingId(null);
        setMode(null);
      });
  }, [settlePersonalTransaction, toast]);

  const modal: SettleEntryModalProps = {
    visible: Boolean(target),
    title: target?.title ?? "Entry",
    remainingMinor: target ? remainingAmountOf(target) : 0,
    totalMinor: target?.amountMinor ?? 0,
    currency: target?.currency ?? "PKR",
    paidMinor: target ? settledAmountOf(target) : 0,
    loading: mode,
    onSettleFull: () => { if (target) settle(target); },
    onSettlePartial: (amountMinor) => { if (target) settle(target, amountMinor); },
    onClose: () => {
      if (!settlingId) choose(null);
    },
  };

  return { settle, choose, settlingId, modal };
}
