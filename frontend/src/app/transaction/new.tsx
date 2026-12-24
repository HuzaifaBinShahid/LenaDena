import { useEffect, useRef, useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { COMPACT_CARD, LayeredGroupCard } from "@/components/groups/LayeredGroupCard";
import { EmptyState } from "@/components/layout/EmptyState";
import { PageHeader } from "@/components/layout/PageHeader";
import { DeleteEntry } from "@/components/ledger/DeleteEntry";
import { FormLoading } from "@/components/ledger/FormLoading";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Screen } from "@/components/ui/Screen";
import { EntryDetails } from "@/features/entries/EntryDetails";
import { FormSection } from "@/features/entries/FormSection";
import { useEntryForm } from "@/features/entries/useEntryForm";
import { groupSkin } from "@/features/groups/groupSkin";
import { deleteEntryWarning } from "@/features/ledger/editRules";
import { useLedgerPlan } from "@/features/ledger/LedgerProvider";
import { getPlanState } from "@/features/ledger/planState";
import { leaveForm } from "@/features/navigation/leaveForm";
import { PersonPicker } from "@/features/people/PersonPicker";
import { usePeopleList, usePeopleSummaries } from "@/features/people/usePeople";
import { usePreferences } from "@/features/preferences/PreferencesProvider";
import { useAppLock } from "@/features/security/AppLockProvider";
import { VoiceEntrySheet } from "@/features/voice/VoiceEntrySheet";
import { VOICE_ENABLED } from "@/lib/features";
import { formatMoney } from "@/lib/format";
import { layout } from "@/theme/layout";
import { colors } from "@/theme/tokens";

/** Screen padding (px-[18px] on each side). */
const SCREEN_GUTTERS = 36;

/**
 * Add an individual balance. `?personId=` only preselects someone from their page; every successful save returns
 * to the home Plan tab. A new name is saved to People by the API.
 *
 * `?id=` edits an existing balance instead: the same form, filled in, with Delete at the bottom. Once a payment is
 * recorded the amount must stay above what has been paid and who owes whom (and the currency) are locked; a fully
 * paid balance keeps its amount (features/ledger/editRules.ts).
 */
export default function NewPersonalTransactionScreen() {
  const params = useLocalSearchParams<{ personId?: string; voice?: string; id?: string }>();
  const openedFor = typeof params.personId === "string" && params.personId ? params.personId : undefined;
  const editingId = typeof params.id === "string" && params.id ? params.id : undefined;
  const { plan, connection } = useLedgerPlan();
  const { speechLocale } = usePreferences();
  const { runWithoutLocking } = useAppLock();
  const summaries = usePeopleSummaries();
  const people = usePeopleList();
  const { width: windowWidth } = useWindowDimensions();
  const [voiceVisible, setVoiceVisible] = useState(false);
  const openedVoice = useRef(false);
  const form = useEntryForm({ openedFor, editingId });
  const { entry, currency, saving, removal } = form;
  const { amountMinor, direction } = form.values;
  const cardWidth = Math.min(windowWidth, layout.contentMax) - SCREEN_GUTTERS - COMPACT_CARD.MARGIN_LEFT;
  const cardName = form.personName || "Individual balance";
  // The preview card is always dark, so its chip keeps the bright tints in both themes.
  const cardChip = direction === "outgoing"
    ? { icon: "arrow-up" as const, label: "You owe", color: colors.coralBright }
    : { icon: "arrow-down" as const, label: "Owed to you", color: colors.mintBright };

  useEffect(() => {
    if (!VOICE_ENABLED || openedVoice.current || params.voice !== "1") return;
    openedVoice.current = true;
    setVoiceVisible(true);
  }, [params.voice]);

  if (editingId && !entry) {
    const loading = getPlanState(plan, connection) === "loading";
    return (
      <Screen>
        <PageHeader title="Edit balance" subtitle="Change the details, or delete it" />
        {loading ? (
          <FormLoading label="Loading this balance" />
        ) : (
          <EmptyState icon="alert-circle" title="This balance isn't available" detail="It may have been deleted, or it belongs to another account." action={{ label: "Go back", onPress: leaveForm }} />
        )}
      </Screen>
    );
  }

  return (
    <Screen>
      <PageHeader title={editingId ? "Edit balance" : "Add individual balance"} subtitle={editingId ? "Change the details, or delete it" : "No group or invite needed"} />
      {VOICE_ENABLED && !editingId ? (
        <View className="mb-4">
          <Button label="Fill by voice" icon="mic" variant="secondary" fullWidth onPress={() => setVoiceVisible(true)} />
        </View>
      ) : null}
      <View style={shape.card}>
        <LayeredGroupCard
          variant="compact"
          width={cardWidth}
          height={COMPACT_CARD.HEIGHT}
          skin={groupSkin()}
          art="full"
          glyph="user"
          name={cardName}
          currency={currency}
          label="Amount"
          amount={formatMoney(amountMinor, currency)}
          chip={cardChip}
          accessibilityLabel={`${cardName}. ${cardChip.label} ${formatMoney(amountMinor, currency)}.`}
        />
      </View>
      <View style={shape.sections}>
        <FormSection title="Who is it with?" detail={summaries.length ? "Type a name, or pick someone you track." : "Type their name. New names are saved to your people."}>
          <Field error={form.errors.person}>
            <PersonPicker
              value={form.values.counterparty}
              onChange={form.setCounterparty}
              summaries={summaries}
              {...(openedFor ? { pinnedId: openedFor } : {})}
              invalid={Boolean(form.errors.person)}
            />
          </Field>
        </FormSection>
        <EntryDetails form={form} />
        <Button
          label={editingId ? "Save changes" : direction === "outgoing" ? "Track what I owe" : "Track what is owed to me"}
          icon="check"
          size="lg"
          fullWidth
          loading={saving}
          disabled={removal.deleting}
          onPress={form.save}
        />
        {entry ? <DeleteEntry removal={removal} label="Delete balance" question="Delete this balance?" warning={deleteEntryWarning(entry)} disabled={saving} /> : null}
      </View>
      {VOICE_ENABLED ? (
        <VoiceEntrySheet
          visible={voiceVisible}
          onClose={() => setVoiceVisible(false)}
          people={people}
          currency={currency}
          defaultLanguage={speechLocale.toLowerCase().startsWith("ur") ? "ur" : "en"}
          runWithoutLocking={runWithoutLocking}
          saving={saving}
          onEdit={form.applyVoiceDraft}
          onSave={form.saveVoiceDraft}
        />
      ) : null}
    </Screen>
  );
}

const shape = StyleSheet.create({
  card: {
    marginLeft: COMPACT_CARD.MARGIN_LEFT,
    marginTop: 2,
    marginBottom: 26,
  },
  sections: {
    gap: 16,
  },
});
