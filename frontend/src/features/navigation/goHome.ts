import { router } from "expo-router";
import type { TabKey } from "@/features/ledger/types";
import { homeRequest } from "./homeRequest";

/**
 * Returns to the Home screen that is already open, on `tab` and scrolled to the top. `router.replace("/")` would put
 * a second Home on top of the first and keep both alive, so every save made the app heavier. Without a Home in the
 * stack (the app was opened by a link) this replaces the current screen with one.
 */
export function goHome(tab: TabKey = "plan") {
  router.dismissTo(homeRequest(tab, Date.now()));
}
