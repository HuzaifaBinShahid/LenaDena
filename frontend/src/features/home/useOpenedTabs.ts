import { startTransition, useCallback, useEffect, useState } from "react";
import type { TabKey } from "@/features/ledger/types";

/** The order tabs are prepared in after the first one. */
const PREPARE: readonly TabKey[] = ["activity", "groups", "reviews"];
const PAUSE_MS = 500;

/**
 * Which home tabs have been drawn. The first shows alone, so opening the app stays quick; once the plan has loaded
 * the others are prepared one at a time in the pauses, and a tapped tab is drawn at once if it isn't ready.
 */
export function useOpenedTabs(tab: TabKey, loaded: boolean) {
  const [opened, setOpened] = useState<readonly TabKey[]>([tab]);
  const open = useCallback((next: TabKey) => setOpened((current) => (current.includes(next) ? current : [...current, next])), []);

  useEffect(() => {
    if (!loaded) return;
    const next = PREPARE.find((key) => !opened.includes(key));
    if (!next) return;
    const timer = setTimeout(() => startTransition(() => open(next)), PAUSE_MS);
    return () => clearTimeout(timer);
  }, [loaded, open, opened]);

  return { opened, open };
}
