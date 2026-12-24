import type { TabKey } from "@/features/ledger/types";

const TABS: readonly TabKey[] = ["plan", "groups", "reviews", "activity"];

export type HomeParams = { tab?: string; at?: string };

/** The link that returns to Home on `tab`. `at` makes each request new, so asking for the same tab twice works twice. */
export function homeRequest(tab: TabKey, now: number) {
  return { pathname: "/" as const, params: { tab, at: String(now) } };
}

/** The tab a link asks Home to show, with a key that tells one request from the next; null when it asks for none. */
export function requestedTab({ tab, at }: HomeParams): { tab: TabKey; key: string } | null {
  const known = TABS.find((item) => item === tab);
  return known ? { tab: known, key: `${known}:${at ?? ""}` } : null;
}
