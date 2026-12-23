import { createElement, useCallback, useMemo, useState } from "react";
import { StyleSheet, Text as NativeText, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { EmptyState } from "@/components/layout/EmptyState";
import { useGrowingCount } from "@/components/layout/NearEnd";
import { PageHeader } from "@/components/layout/PageHeader";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { BalanceChip } from "@/components/people/BalanceChip";
import { InviteCard, InviteRow } from "@/components/people/InviteCard";
import { PersonAvatar } from "@/components/people/PersonAvatar";
import { PersonHeroCard } from "@/components/people/PersonHeroCard";
import { StatementCard } from "@/components/people/StatementCard";
import { Button } from "@/components/ui/Button";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { EntryTile } from "@/components/ui/EntryTile";
import { Icon } from "@/components/ui/Icon";
import { LedgerList, LedgerRow } from "@/components/ui/LedgerRow";
import { Screen } from "@/components/ui/Screen";
import { SettleActions } from "@/components/ui/SettleActions";
import { SettleEntryModal, type SettleMode } from "@/components/ui/SettleEntryModal";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { useLedgerActions, useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { remainingAmountOf, settledAmountOf } from "@/features/ledger/amounts";
import { getPlanState } from "@/features/ledger/planState";
import type { Person, TransactionItem } from "@/features/ledger/types";
import {
  balanceStatement,
  describePersonEntry,
  groupEntriesByMonth,
  indexPersonEntries,
  isHistoryPersonId,
  personFirstName,
  summarizePerson,
  type PersonSummary,
} from "@/features/people/people";
import { addBalanceHref, peopleHref, personFormHref } from "@/features/people/routes";
import { usePeopleList } from "@/features/people/usePeople";
import { usePersonInvite } from "@/features/people/usePersonInvite";
import { useShare } from "@/features/share/useShare";
import { errorMessage } from "@/lib/api";
import { dateToIso, formatDayMonth, formatLongDate, formatMoney, formatMonth, todayDate } from "@/lib/format";
import { takeRows } from "@/lib/growingList";
import { makeStyles } from "@/theme/ThemeProvider";
import { colors } from "@/theme/tokens";

const NO_ENTRIES: readonly TransactionItem[] = [];

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** A person's page: who they are, where you stand (in plain words), and every entry with them by month. */
export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { plan, connection } = useLedgerPlan();
  const { refresh, settlePersonalTransaction, settlePersonalTransactions } = useLedgerActions();
  const { shareEntry, sharing } = useShare();
  const toast = useToast();
  const styles = useStyles();
  const [settleTarget, setSettleTarget] = useState<TransactionItem | null>(null);
  const [settlingId, setSettlingId] = useState<string | null>(null);
  const [settleMode, setSettleMode] = useState<SettleMode | null>(null);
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
              detail="Their balance and history show up once LenaDena reconnects."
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

  const first = personFirstName(person.name);
  const added = person.createdAt ? /^\d{4}-\d{2}-\d{2}/.exec(person.createdAt)?.[0] : undefined;

  // One path for both buttons: no amount settles everything still open, an amount records a part payment.
  const settle = (item: TransactionItem, amountMinor?: number) => {
    if (settlingId) return;
    const remaining = remainingAmountOf(item);
    const left = amountMinor === undefined ? 0 : Math.max(0, remaining - amountMinor);
    setSettlingId(item.id);
    setSettleMode(amountMinor === undefined ? "full" : "partial");
    void settlePersonalTransaction(item.id, amountMinor)
      .then(() => {
        setSettleTarget(null);
        if (left > 0) {
          toast.success("Partial payment saved", `${formatMoney(amountMinor ?? 0, item.currency)} recorded. ${formatMoney(left, item.currency)} is still open with ${first}.`);
        } else {
          toast.success("Marked as settled", `${item.title} left your open balance with ${first} and stays in their history.`);
        }
      })
      .catch((error: unknown) => toast.error("Couldn't settle the entry", errorMessage(error)))
      .finally(() => {
        setSettlingId(null);
        setSettleMode(null);
      });
  };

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
      <Hero summary={summary} />
      <StatementCard person={person} entries={entries} />
      <InviteSection person={person} />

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
          <EntryMonths personId={person.id} entries={entries} today={today} settlingId={settlingId} sharingId={sharing} onSettle={settle} onCustom={setSettleTarget} onShare={shareWithPerson} />
        )}
      </View>

      <SettleEntryModal
        visible={Boolean(settleTarget)}
        title={settleTarget?.title ?? "Entry"}
        remainingMinor={settleTarget ? remainingAmountOf(settleTarget) : 0}
        totalMinor={settleTarget?.amountMinor ?? 0}
        currency={settleTarget?.currency ?? "PKR"}
        paidMinor={settleTarget ? settledAmountOf(settleTarget) : 0}
        loading={settleMode}
        onSettleFull={() => settleTarget && settle(settleTarget)}
        onSettlePartial={(amountMinor) => settleTarget && settle(settleTarget, amountMinor)}
        onClose={() => {
          if (!settlingId) setSettleTarget(null);
        }}
      />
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

/**
 * Invite them to LenaDena: share a message from any app (anyone, saved or not), or have LenaDena email them (saved
 * people with an email; one invite every 12 hours). Names remembered only from past entries can share but not email.
 */
function InviteSection({ person }: { person: Person }) {
  const { share, email, sharing, emailing } = usePersonInvite();
  const [sentKey, setSentKey] = useState<string | null>(null);
  const first = personFirstName(person.name);
  const remembered = isHistoryPersonId(person.id);
  const address = person.email?.trim();
  const key = `${person.id}:${address ?? ""}`;
  const sent = sentKey === key;

  return (
    <View style={shape.invite}>
      <InviteCard
        title={`Invite ${first} to LenaDena`}
        footnote={remembered ? `To email ${first} an invite, save them with their email first.` : undefined}
      >
        {remembered ? null : (
          <InviteRow
            key="email"
            icon="send"
            muted={!address}
            title="Email an invite"
            detail={!address
              ? "Add their email in Edit to send one."
              : sent
                ? `Sent to ${address}. You can send another in 12 hours.`
                : `LenaDena emails ${address} how to get the app.`}
            trailing={(
              <Button
                label={sent ? "Sent" : "Send"}
                {...(sent ? { icon: "check" as const } : {})}
                size="sm"
                variant={sent ? "secondary" : "primary"}
                loading={emailing}
                disabled={!address || sent}
                accessibilityHint={address ? `Emails ${first} an invite to LenaDena` : "Add their email first"}
                onPress={async () => {
                  if (await email(person)) setSentKey(key);
                }}
              />
            )}
          />
        )}
        <InviteRow
          key="share"
          icon="share"
          title="Share an invite"
          detail="A ready-to-send message for WhatsApp, SMS or any app."
          trailing={(
            <Button
              label="Share"
              size="sm"
              variant="secondary"
              loading={sharing}
              accessibilityHint={`Opens the share sheet with an invite for ${first}`}
              onPress={() => share(person.name)}
            />
          )}
        />
      </InviteCard>
    </View>
  );
}

/** Their history by month, drawn in parts: it sits inside the screen's scroll view, which says when more is needed. */
function EntryMonths({ personId, entries, ...rows }: { personId: string; entries: readonly TransactionItem[] } & Omit<EntryListProps, "items">) {
  const styles = useStyles();
  const months = useMemo(() => groupEntriesByMonth(entries), [entries]);
  const { count, hasMore, showMore } = useGrowingCount(entries.length, personId);
  const shown = useMemo(() => takeRows(months, count), [count, months]);
  return (
    <View style={shape.months}>
      {shown.map((month, index) => (
        <View key={month.month || "undated"}>
          <View style={shape.monthHeader}>
            {createElement(NativeText, { accessibilityRole: "header", numberOfLines: 1, style: styles.monthLabel }, month.month ? formatMonth(month.month, "long", true) : "Undated")}
            {createElement(NativeText, { numberOfLines: 1, style: styles.monthCount }, plural(months[index]?.items.length ?? month.items.length, "entry", "entries"))}
          </View>
          <EntryList items={month.items} {...rows} />
        </View>
      ))}
      {hasMore ? <Button label="Show more" icon="chevron-down" iconSide="right" variant="ghost" size="sm" onPress={showMore} /> : null}
    </View>
  );
}

type EntryListProps = {
  items: TransactionItem[];
  today: string;
  settlingId: string | null;
  /** The `useShare` key in flight, so the entry being shared shows a spinner. */
  sharingId: string | null;
  onSettle: (item: TransactionItem) => void;
  onCustom: (item: TransactionItem) => void;
  onShare: (item: TransactionItem) => void;
};

function EntryList({ items, today, settlingId, sharingId, onSettle, onCustom, onShare }: EntryListProps) {
  return (
    <LedgerList>
      {items.map((item, index) => {
        const copy = describePersonEntry(item, today);
        return (
          <LedgerRow
            key={item.id}
            leading={<EntryTile icon={copy.tile.icon} tone={copy.tile.tone} {...(copy.tile.badge ? { badge: copy.tile.badge } : {})} />}
            title={copy.title}
            subtitle={copy.subtitle}
            {...(item.note?.trim() ? { note: item.note.trim() } : {})}
            amount={copy.amount}
            status={copy.status}
            divider={index > 0}
            accessibilityLabel={copy.accessibilityLabel}
            footerFlush
            footer={(
              <View style={shape.entryFooter}>
                {copy.canSettle ? (
                  <SettleActions
                    title={copy.title}
                    loading={settlingId === item.id}
                    onSettle={() => onSettle(item)}
                    onCustom={() => onCustom(item)}
                  />
                ) : null}
                <View style={shape.pairRow}>
                  {item.canEdit ? (
                    <View style={shape.pairCell}>
                      <Button
                        label="Edit"
                        icon="edit"
                        size="sm"
                        variant="soft"
                        fullWidth
                        onPress={() => router.push({ pathname: "/transaction/new", params: { id: item.id } })}
                        accessibilityHint={`Change or delete ${copy.title}`}
                      />
                    </View>
                  ) : null}
                  <View style={shape.pairCell}>
                    <Button
                      label="Share"
                      icon="share"
                      size="sm"
                      variant="soft"
                      fullWidth
                      loading={sharingId === `entry:${item.id}`}
                      onPress={() => onShare(item)}
                      accessibilityHint={`Opens the share sheet with a message about ${copy.title}`}
                    />
                  </View>
                </View>
              </View>
            )}
          />
        );
      })}
    </LedgerList>
  );
}

/** The contact card: photo or initials with the status ring, name, email, the balance in words, and actions. */
function Hero({ summary }: { summary: PersonSummary }) {
  const styles = useStyles();
  const { person } = summary;
  const statement = balanceStatement(summary);
  // The largest amount leads; with several currencies the chips below break every one down.
  const lead = statement.amounts[0];
  const amountColor = statement.tone === "positive" ? colors.mintBright : statement.tone === "negative" ? colors.coralBright : colors.white;
  const status = summary.standing === "owed" || summary.standing === "owe" || summary.standing === "mixed" ? summary.standing : "none";
  const leaning = summary.balances.filter((balance) => balance.netMinor !== 0);
  const lastActivity = summary.lastActivityMs !== undefined ? formatDayMonth(dateToIso(new Date(summary.lastActivityMs))) : null;
  const meta = [
    summary.openCount ? plural(summary.openCount, "open entry", "open entries") : null,
    lastActivity ? `last activity ${lastActivity}` : null,
  ].filter(Boolean).join(" · ");
  const email = person.email?.trim();

  return (
    <PersonHeroCard>
      <View style={shape.identity}>
        <PersonAvatar name={person.name} uri={person.avatarUrl} size={88} status={status} ringTone="bright" />
        {createElement(NativeText, { accessibilityRole: "header", numberOfLines: 2, style: styles.name }, person.name)}
        <View style={shape.emailRow}>
          <Icon name={email ? "mail" : "at"} size={14} color="rgba(255,255,255,0.6)" />
          {createElement(NativeText, { numberOfLines: 1, style: [styles.email, !email && styles.emailMissing] }, email || "No email")}
        </View>
      </View>

      <View style={styles.divider} />

      <View style={shape.statement} accessible accessibilityLabel={`${statement.sentence}.${meta ? ` ${meta}.` : ""}`}>
        {createElement(NativeText, { style: styles.headline }, statement.headline)}
        {lead ? (
          createElement(NativeText, { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: 0.6, style: [styles.amount, { color: amountColor }] }, lead)
        ) : summary.standing === "settled" || summary.standing === "even" ? (
          <View style={styles.settledMark}>
            <Icon name="check" size={22} color={colors.mintBright} />
          </View>
        ) : null}
        {meta ? createElement(NativeText, { style: styles.meta }, meta) : null}
      </View>

      {leaning.length > 1 ? (
        <View style={shape.breakdown}>
          {leaning.map((balance) => (
            <BalanceChip
              key={balance.currency}
              appearance="hero"
              label={`${balance.currency} · ${balance.netMinor > 0 ? "Owes you" : "You owe"}`}
              value={formatMoney(Math.abs(balance.netMinor), balance.currency)}
              tone={balance.netMinor > 0 ? "positive" : "negative"}
            />
          ))}
        </View>
      ) : null}

      <View style={shape.actions}>
        <View style={shape.action}>
          <Button label="Add balance" icon="plus" variant="bright" fullWidth onPress={() => router.push(addBalanceHref(person.id))} />
        </View>
        <View style={shape.action}>
          {isHistoryPersonId(summary.person.id) ? (
            // Remembered from past entries but not saved yet: saving adds their email or photo.
            <Button label="Save person" icon="user-plus" variant="glass" fullWidth onPress={() => router.push(personFormHref({ name: summary.person.name }))} />
          ) : (
            <Button label="Edit" icon="edit" variant="glass" fullWidth onPress={() => router.push(personFormHref({ id: summary.person.id }))} />
          )}
        </View>
      </View>
    </PersonHeroCard>
  );
}

// Hero text sits on the always-dark violet card, so it uses fixed white and bright tints in both themes.
const useStyles = makeStyles((c) => ({
  name: {
    marginTop: 14,
    textAlign: "center",
    fontFamily: "Manrope_800ExtraBold",
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.4,
    color: colors.white,
  },
  email: {
    flexShrink: 1,
    fontFamily: "Manrope_500Medium",
    fontSize: 13,
    lineHeight: 18,
    color: "rgba(255,255,255,0.72)",
  },
  emailMissing: {
    color: "rgba(255,255,255,0.5)",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 18,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  headline: {
    textAlign: "center",
    fontFamily: "Manrope_700Bold",
    fontSize: 16,
    lineHeight: 22,
    color: "rgba(255,255,255,0.86)",
  },
  amount: {
    marginTop: 2,
    textAlign: "center",
    fontFamily: "Manrope_800ExtraBold",
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: -0.8,
  },
  settledMark: {
    marginTop: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(111,224,184,0.16)",
  },
  meta: {
    marginTop: 6,
    textAlign: "center",
    fontFamily: "Manrope_500Medium",
    fontSize: 12,
    lineHeight: 16,
    color: "rgba(255,255,255,0.62)",
  },
  loadingLabel: {
    marginTop: 10,
    fontFamily: "Manrope_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: c.slate,
  },
  monthLabel: {
    flexShrink: 1,
    fontFamily: "Manrope_700Bold",
    fontSize: 13,
    lineHeight: 18,
    color: c.ink,
  },
  monthCount: {
    fontFamily: "Manrope_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: c.slate,
  },
}));

const shape = StyleSheet.create({
  entryFooter: {
    gap: 8,
  },
  // Edit and Share share one line, half the width each.
  pairRow: {
    flexDirection: "row",
    gap: 8,
  },
  pairCell: {
    flex: 1,
  },
  identity: {
    alignItems: "center",
    paddingTop: 4,
  },
  emailRow: {
    marginTop: 4,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  statement: {
    alignItems: "center",
  },
  breakdown: {
    marginTop: 16,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
  },
  actions: {
    marginTop: 20,
    flexDirection: "row",
    gap: 10,
  },
  action: {
    flex: 1,
  },
  invite: {
    marginTop: 26,
  },
  history: {
    marginTop: 30,
  },
  months: {
    gap: 18,
  },
  monthHeader: {
    marginBottom: 8,
    paddingHorizontal: 4,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  loading: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
  },
});
