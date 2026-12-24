import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { NearEndContext, type NearEnd } from "@/components/layout/NearEnd";
import { HoldLedgerPlan } from "@/features/ledger/LedgerProvider";

const PaneActiveContext = createContext(true);

/** Whether the tab this is used in is the one on screen. */
export function useTabActive() {
  return useContext(PaneActiveContext);
}

/**
 * Keeps a home tab ready while another one is on screen: it is folded to no height, out of reach of touch and
 * screen readers, and does no work when the plan changes until it is shown again. Its content keeps its own size,
 * so swiped cards stay where they were and nothing is measured again.
 */
export function TabPane({ active, children }: { active: boolean; children: ReactNode }) {
  const outer = useContext(NearEndContext);
  const shown = useRef(active);
  const pane = useRef<View>(null);
  useEffect(() => { shown.current = active; }, [active]);
  // The web has no "no-hide-descendants": `inert` keeps the keyboard and screen readers out of a hidden tab.
  useEffect(() => {
    if (Platform.OS === "web") (pane.current as unknown as HTMLElement | null)?.toggleAttribute("inert", !active);
  }, [active]);
  const nearEnd = useMemo<NearEnd | null>(
    () => outer && { subscribe: (listener) => outer.subscribe(() => { if (shown.current) listener(); }) },
    [outer],
  );
  return (
    <View
      ref={pane}
      collapsable={false}
      style={active ? undefined : styles.hidden}
      pointerEvents={active ? "auto" : "none"}
      aria-hidden={!active}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
    >
      <PaneActiveContext.Provider value={active}>
        <NearEndContext.Provider value={nearEnd}>
          <HoldLedgerPlan hold={!active}>{children}</HoldLedgerPlan>
        </NearEndContext.Provider>
      </PaneActiveContext.Provider>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: {
    height: 0,
    overflow: "hidden",
    opacity: 0,
  },
});
