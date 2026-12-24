import { createElement } from "react";
import { StyleSheet, Text as NativeText, View } from "react-native";
import { router } from "expo-router";
import { BalanceChip } from "@/components/people/BalanceChip";
import { PersonAvatar } from "@/components/people/PersonAvatar";
import { PersonHeroCard } from "@/components/people/PersonHeroCard";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { balanceStatement, isHistoryPersonId, type PersonSummary } from "@/features/people/people";
import { addBalanceHref, personFormHref } from "@/features/people/routes";
import { dateToIso, formatDayMonth, formatMoney, plural } from "@/lib/format";
import { colors } from "@/theme/tokens";

/** The contact card: photo or initials with the status ring, name, email, the balance in words, and actions. */
export function PersonHero({ summary }: { summary: PersonSummary }) {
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
      <View style={styles.identity}>
        <PersonAvatar name={person.name} uri={person.avatarUrl} size={88} status={status} ringTone="bright" />
        {createElement(NativeText, { accessibilityRole: "header", numberOfLines: 2, style: styles.name }, person.name)}
        <View style={styles.emailRow}>
          <Icon name={email ? "mail" : "at"} size={14} color="rgba(255,255,255,0.6)" />
          {createElement(NativeText, { numberOfLines: 1, style: [styles.email, !email && styles.emailMissing] }, email || "No email")}
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.statement} accessible accessibilityLabel={`${statement.sentence}.${meta ? ` ${meta}.` : ""}`}>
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
        <View style={styles.breakdown}>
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

      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Add balance" icon="plus" variant="bright" fullWidth onPress={() => router.push(addBalanceHref(person.id))} />
        </View>
        <View style={styles.action}>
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
const styles = StyleSheet.create({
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
});
