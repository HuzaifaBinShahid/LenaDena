import { startTransition, useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useLaunched } from "@/components/brand/launch";
import { ExpenseScopeModal } from "@/components/expense/ExpenseScopeModal";
import { TabDock, type TabDockProps } from "@/components/navigation/TabDock";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/features/auth/AuthProvider";
import { ActivityView } from "@/features/home/ActivityView";
import { GroupsView } from "@/features/home/GroupsView";
import { homeChrome } from "@/features/home/homeChrome";
import { PlanView } from "@/features/home/PlanView";
import { requestedTab, type HomeParams } from "@/features/navigation/homeRequest";
import { PushPrompt } from "@/features/push/PushPrompt";
import { ReviewsView } from "@/features/home/ReviewsView";
import { TabPage, type TabScrolls } from "@/features/home/TabPage";
import type { HomeTabProps } from "@/features/home/tab-props";
import { useOpenedTabs } from "@/features/home/useOpenedTabs";
import { useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState, reviewsWaiting } from "@/features/ledger/planState";
import type { TabKey } from "@/features/ledger/types";
import { useTheme } from "@/theme/ThemeProvider";

const TABS: { key: TabKey; View: ComponentType<HomeTabProps> }[] = [
  { key: "plan", View: PlanView },
  { key: "groups", View: GroupsView },
  { key: "reviews", View: ReviewsView },
  { key: "activity", View: ActivityView },
];

export default function HomeScreen() {
  const params = useLocalSearchParams<HomeParams>();
  const { plan, connection } = useLedgerPlan();
  const { configured, ready, session } = useAuth();
  const { colors: c, isDark } = useTheme();
  const scrolls: TabScrolls = useRef({});
  // A deep link can choose the first visible tab, but it must not keep re-selecting Activity
  // after someone has tapped Home. This was especially noticeable after saving a balance.
  const appliedRouteTab = useRef<string | undefined>(undefined);
  const [tab, setTab] = useState<TabKey>("plan");
  const [scopeVisible, setScopeVisible] = useState(false);
  const planState = getPlanState(plan, connection);
  const placeholder = planState === "loading" || planState === "offline";
  // The other tabs and the prompt wait for the launch screen to go, so it leaves smoothly.
  const launched = useLaunched();
  const { opened, open } = useOpenedTabs(tab, launched && !placeholder);

  const reviewCount = reviewsWaiting(plan);
  const dockTabs = useMemo<TabDockProps<TabKey>["tabs"]>(() => [
    { key: "plan", label: "Plan", icon: "home", activeIcon: "home-active" },
    { key: "groups", label: "Groups", icon: "users", activeIcon: "users-active" },
    { key: "reviews", label: "Reviews", icon: "check-circle-outline", activeIcon: "check-circle", badge: reviewCount },
    { key: "activity", label: "Activity", icon: "chart", activeIcon: "chart-active" },
  ], [reviewCount]);

  const changeTab = useCallback((next: TabKey) => {
    // The tap is answered first: the bar and the page's header. Content that isn't drawn yet follows without blocking.
    setTab(next);
    startTransition(() => open(next));
    scrolls.current[next]?.scrollTo({ y: 0, animated: false });
  }, [open]);
  const openAddEntry = useCallback(() => setScopeVisible(true), []);
  const closeAddEntry = useCallback(() => setScopeVisible(false), []);

  useEffect(() => {
    const requested = requestedTab({ tab: params.tab, at: params.at });
    if (requested && appliedRouteTab.current !== requested.key) changeTab(requested.tab);
    appliedRouteTab.current = requested?.key;
  }, [changeTab, params.at, params.tab]);

  if (configured && !ready) {
    // The always-dark brand night in both themes (bg-ink would turn light in dark mode).
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-night">
        <StatusBar style="light" />
        <Spinner size="large" tone="mint" />
      </SafeAreaView>
    );
  }

  if (ready && configured && !session) {
    return <Redirect href="/auth" />;
  }

  return (
    <View style={[styles.root, { backgroundColor: c.canvas }]}>
      <StatusBar style={launched ? homeChrome(tab, c, isDark).statusBar : "light"} />
      {TABS.map(({ key, View: TabView }) => (
        <TabPage
          key={key}
          tab={key}
          active={key === tab}
          ready={opened.includes(key)}
          View={TabView}
          scrolls={scrolls}
          onAddEntry={openAddEntry}
          onChangeTab={changeTab}
        />
      ))}
      <TabDock
        tabs={dockTabs}
        value={tab}
        onChange={changeTab}
        barColor={c.shell}
        centerAction={{ label: "Add entry", hint: "Choose an individual or group entry", onPress: openAddEntry }}
      />
      <ExpenseScopeModal
        visible={scopeVisible}
        onClose={closeAddEntry}
        onIndividual={() => {
          closeAddEntry();
          router.push("/transaction/new");
        }}
        onGroup={() => {
          closeAddEntry();
          router.push("/expense/new");
        }}
        onVoice={() => {
          closeAddEntry();
          router.push({ pathname: "/transaction/new", params: { voice: "1" } });
        }}
      />
      <PushPrompt enabled={launched && !placeholder && !scopeVisible} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
