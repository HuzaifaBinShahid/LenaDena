import { createContext, memo, useContext, useEffect, useRef, type ComponentType, type RefObject } from "react";
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { AppHeader, type AppHeaderProps } from "@/components/layout/AppHeader";
import { NearEndContext, useNearEndSource } from "@/components/layout/NearEnd";
import { dockContentPadding } from "@/components/navigation/TabDock";
import { Spinner } from "@/components/ui/Spinner";
import { InvitationsBanner } from "@/features/groups/InvitationsBanner";
import { homeChrome } from "@/features/home/homeChrome";
import type { HomeTabProps } from "@/features/home/tab-props";
import { HoldLedgerPlan, useInvitations, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState, isNewAccount, reviewsWaiting } from "@/features/ledger/planState";
import type { TabKey } from "@/features/ledger/types";
import { layout } from "@/theme/layout";
import { useTheme } from "@/theme/ThemeProvider";

const PageActiveContext = createContext(true);

/** Whether the tab this is used in is the one on screen. */
export function useTabActive() {
  return useContext(PageActiveContext);
}

/** Header copy for the tabs that use the title variant (§3.2). Plan uses the greeting. */
const TITLES: Record<Exclude<TabKey, "plan">, { eyebrow: string; title: string }> = {
  groups: { eyebrow: "Your circles", title: "Groups" },
  reviews: { eyebrow: "Confirm and track", title: "Payments" },
  activity: { eyebrow: "Balance history", title: "Activity" },
};

/** The scroll view of every tab, so Home can send one back to its top. */
export type TabScrolls = RefObject<Partial<Record<TabKey, ScrollView | null>>>;

type TabPageProps = HomeTabProps & {
  tab: TabKey;
  active: boolean;
  /** Whether the content may be drawn yet; until then the header shows over a spinner. */
  ready: boolean;
  View: ComponentType<HomeTabProps>;
  scrolls: TabScrolls;
};

/**
 * One home tab: a full-screen page with its own scroll view. All pages lie on top of each other and only the active one
 * is visible, so showing another never changes a size and the phone has nothing to lay out again.
 */
export const TabPage = memo(function TabPage({ tab, active, ready, View: TabView, scrolls, onAddEntry, onChangeTab }: TabPageProps) {
  const { colors: c, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { scrollProps, nearEnd } = useNearEndSource();
  const chrome = homeChrome(tab, c, isDark);
  const page = useRef<View>(null);
  // The web has no "no-hide-descendants": `inert` keeps the keyboard and screen readers out of a hidden tab.
  useEffect(() => {
    if (Platform.OS === "web") (page.current as unknown as HTMLElement | null)?.toggleAttribute("inert", !active);
  }, [active]);

  return (
    <View
      ref={page}
      collapsable={false}
      style={[styles.page, { backgroundColor: c.canvas }, active ? null : styles.hidden]}
      pointerEvents={active ? "auto" : "none"}
      aria-hidden={!active}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
    >
      <PageActiveContext.Provider value={active}>
        <HoldLedgerPlan hold={!active}>
          <ScrollView
            ref={(view) => { scrolls.current[tab] = view; }}
            {...scrollProps}
            contentInsetAdjustmentBehavior="never"
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: dockContentPadding(insets.bottom) }}
          >
            {/* Paints the pull-down overscroll area in the tab's top surface. */}
            <View pointerEvents="none" style={[styles.overscroll, { backgroundColor: chrome.surface }]} />
            <TabHeader tab={tab} surface={chrome.surface} tone={chrome.tone} onChangeTab={onChangeTab} />
            {ready ? (
              <NearEndContext.Provider value={nearEnd}>
                <TabView onAddEntry={onAddEntry} onChangeTab={onChangeTab} />
              </NearEndContext.Provider>
            ) : (
              <View style={styles.preparing}><Spinner /></View>
            )}
          </ScrollView>
        </HoldLedgerPlan>
      </PageActiveContext.Provider>
      {/* Status bar scrim with a short fade, so scrolled content never runs under the clock. */}
      <View pointerEvents="none" style={[styles.scrim, { height: insets.top, backgroundColor: chrome.surface }]} />
      <LinearGradient pointerEvents="none" colors={[chrome.surface, chrome.surfaceClear]} style={[styles.scrimFade, { top: insets.top }]} />
    </View>
  );
});

type TabHeaderProps = Pick<HomeTabProps, "onChangeTab"> & Pick<AppHeaderProps, "tone"> & { tab: TabKey; surface: string };

const TabHeader = memo(function TabHeader({ tab, surface, tone, onChangeTab }: TabHeaderProps) {
  const { plan, connection } = useLedgerPlan();
  const invitations = useInvitations();
  const insets = useSafeAreaInsets();
  const column = Math.min(useWindowDimensions().width, layout.contentMax);
  const planState = getPlanState(plan, connection);
  return (
    <>
      <View style={{ backgroundColor: surface, paddingTop: insets.top + 12 }}>
        <View style={[styles.headerColumn, { width: column }]}>
          <AppHeader
            variant={tab === "plan" ? "greeting" : "title"}
            {...(tab === "plan" ? null : TITLES[tab])}
            name={plan.user.name}
            {...(plan.user.avatarUrl ? { avatarUrl: plan.user.avatarUrl } : null)}
            placeholder={planState === "loading" || planState === "offline"}
            newAccount={planState === "empty" && isNewAccount(plan)}
            connection={connection}
            tone={tone}
            surfaceColor={surface}
            reviewCount={reviewsWaiting(plan)}
            onOpenReviews={() => onChangeTab("reviews")}
          />
        </View>
      </View>
      {invitations.length > 0 ? (
        <View style={[styles.headerColumn, styles.banner, { width: column }]}>
          <InvitationsBanner count={invitations.length} onPress={() => router.push("/invitations" as Href)} />
        </View>
      ) : null}
    </>
  );
});

const styles = StyleSheet.create({
  page: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  // Only the opacity: any change of size or display would lay the whole page out again.
  hidden: {
    opacity: 0,
  },
  overscroll: {
    position: "absolute",
    top: -800,
    left: 0,
    right: 0,
    height: 800,
  },
  headerColumn: {
    alignSelf: "center",
  },
  banner: {
    marginTop: 12,
  },
  preparing: {
    paddingTop: 96,
    alignItems: "center",
  },
  scrim: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    elevation: 30,
  },
  scrimFade: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 16,
    zIndex: 30,
  },
});
