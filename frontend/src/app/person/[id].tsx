import { createElement, useCallback, useMemo, useState } from "react";
import { StyleSheet, Text as NativeText, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { EmptyState } from "@/components/layout/EmptyState";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { StatementCard } from "@/components/people/StatementCard";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { LedgerList } from "@/components/ui/LedgerRow";
import { Screen } from "@/components/ui/Screen";
import { SettleEntryModal } from "@/components/ui/SettleEntryModal";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { useLedgerActions, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState } from "@/features/ledger/planState";
import type { TransactionItem } from "@/features/ledger/types";
import { useSettleEntry } from "@/features/ledger/useSettleEntry";
import { indexPersonEntries, personFirstName, summarizePerson } from "@/features/people/people";
import { addBalanceHref, peopleHref } from "@/features/people/routes";
import { PersonHero } from "@/features/people/PersonHero";
import { PersonHistory } from "@/features/people/PersonHistory";
import { PersonInvite } from "@/features/people/PersonInvite";
import { usePeopleList } from "@/features/people/usePeople";
import { useShare } from "@/features/share/useShare";
import { errorMessage } from "@/lib/api";
import { formatLongDate, plural, todayDate } from "@/lib/format";
import { makeStyles } from "@/theme/ThemeProvider";

const NO_ENTRIES: readonly TransactionItem[] = [];

/** A person's page: who they are, where you stand (in plain words), and every entry with them by month. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, connection } = useLedgerPlan();
  const { refresh, settlePersonalTransactions } = useLedgerActions();
  const { shareEntry, sharing } = useShare();
  const toast = useToast();
  const styles = useStyles();
  const [settleAllVisible, setSettleAllVisible] = useState(false);
  const [settlingAll, setSettlingAll] = useState(false);
  const planState = getPlanState(plan, connection);
  // Includes names remembered from past entries, so every name in the People list opens a page.
  const people = usePeopleList();
  const person = people.find((item) => item.id === id);
  const { transactions } = plan;
  const entries = useMemo(
    () => (person ? indexPersonEntries(people, transactions).get(person.id) ?? NO_ENTRIES : NO_ENTRIES),
    [people, person, transactions],
  );
  const summary = useMemo(() => (person ? summarizePerson(person, entries) : null), [entries, person]);
  const openEntries = useMemo(() => entries.filter((item) => item.status !== "settled"), [entries]);
  const today = todayDate();
  const personName = person?.name ?? "";
  const first = personFirstName(personName);
  const { settle, choose, settlingId, modal } = useSettleEntry({
    nameOf: () => first,
    settledText: (item) => `${item.title} left your open balance with ${first} and stays in their history.`,
  });
  const shareWithPerson = useCallback((item: TransactionItem) => void shareEntry(item, personName), [personName, shareEntry]);

  if (!person || !summary) {
    const loading = planState === "loading";
    const offline = planState === "offline";
    return (
      <Screen>
        <PageHeader title="Person" />
        {loading ? (
          <LedgerList>
            <View style={shape.loading} accessible accessibilityLabel="Loading this person">
              <Spinner />
              {createElement(NativeText, { maxFontSizeMultiplier: 1.4, style: styles.loadingLabel }, "Loading")}
            </View>
          </LedgerList>
        ) : offline ? (
          <LedgerList>
            <EmptyState
              variant="inset"
              icon="alert-circle"
              title="Couldn't load this person"
              detail="Their balance and history show up once Fairvault reconnects."
              action={{ label: "Try again", onPress: () => void refresh() }}
            />
          </LedgerList>
        ) : (
          <EmptyState
            icon="user"
            illustration="groups"
            title="Not in your people"
            detail="They may have been removed. Entries with them stay in Activity."
            action={{ label: "See people", icon: "users", onPress: () => router.replace(peopleHref) }}
          />
        )}
      </Screen>
    );
  }

  const added = person.createdAt ? /^\d{4}-\d{2}-\d{2}/.exec(person.createdAt)?.[0] : undefined;

  const settleAll = () => {
    if (!openEntries.length) return;
    setSettlingAll(true);
    void settlePersonalTransactions(openEntries.map((item) => item.id))
      .then(() => {
        setSettleAllVisible(false);
        toast.success("All entries marked as settled", `${plural(openEntries.length, "entry", "entries")} left your open balance with ${first} and stay in their history.`);
      })
      .catch((error: unknown) => toast.error("Couldn't settle all entries", errorMessage(error)))
      .finally(() => setSettlingAll(false));
  };

  return (
    <Screen>
      <PageHeader title="Person" subtitle={added ? `Added ${formatLongDate(added)} · private to you` : "Private to you"} />
      <PersonHero summary={summary} />
      <StatementCard person={person} entries={entries} />
      <PersonInvite person={person} />

      <View style={shape.history}>
        <SectionHeader
          title="History"
          detail={summary.entryCount ? `${plural(summary.entryCount, "entry", "entries")} · ${summary.openCount} open` : `Everything with ${first} collects here`}
          {...(openEntries.length ? { action: { label: "Mark all settled", icon: "check" as const, onPress: () => setSettleAllVisible(true) } } : {})}
        />
        {summary.entryCount === 0 ? (
          <LedgerList>
            <EmptyState
              variant="inset"
              icon="file-text"
              title="No entries yet"
              detail={`Add what you lent ${first} or borrowed from them. It shows up here and in Activity.`}
              action={{ label: "Add balance", icon: "plus", onPress: () => router.push(addBalanceHref(person.id)) }}
            />
          </LedgerList>
        ) : (
          <PersonHistory personId={person.id} entries={entries} today={today} settlingId={settlingId} sharingId={sharing} onSettle={settle} onCustom={choose} onShare={shareWithPerson} />
        )}
      </View>

      <SettleEntryModal {...modal} />
      <ConfirmModal
        visible={settleAllVisible}
        title="Mark all as settled?"
        detail={`${plural(openEntries.length, "open entry", "open entries")} will leave your open balance with ${first}. Their history will remain visible.`}
        confirmLabel="Mark all settled"
        cancelLabel="Keep open"
        loading={settlingAll}
        onConfirm={settleAll}
        onClose={() => setSettleAllVisible(false)}
      />
    </Screen>
  );
}

const useStyles = makeStyles((c) => ({
  loadingLabel: {
    marginTop: 10,
    fontFamily: "Manrope_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: c.slate,
  },
}));

const shape = StyleSheet.create({
  history: {
    marginTop: 30,
  },
  loading: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
  },
});
