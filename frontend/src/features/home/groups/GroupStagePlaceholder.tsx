import { StyleSheet, View } from "react-native";
import { router } from "expo-router";
import { CARD, CardLoadingBody, CardOfflineBody, CardPrompt, LayeredGroupCard, StageFab } from "@/components/groups/LayeredGroupCard";
import { groupSkin } from "@/features/groups/groupSkin";
import type { PlanState } from "@/features/ledger/planState";
import { colors } from "@/theme/tokens";

type GroupStagePlaceholderProps = {
  planState: PlanState;
  card: { width: number; height: number };
  height: number;
  onRetry: () => void;
};

/** The card shown when there is no group to show: while loading, offline, or before the first group. */
export function GroupStagePlaceholder({ planState, card, height, onRetry }: GroupStagePlaceholderProps) {
  const shared = { variant: "hero", width: card.width, height: card.height, skin: groupSkin(), art: "muted", glyph: "users", label: "Your position" } as const;
  if (planState === "loading") {
    return (
      <View style={[styles.stage, { height }]}>
        <LayeredGroupCard {...shared} name="Your groups" body={<CardLoadingBody label="Loading your groups" />} accessibilityLabel="Loading your groups" />
      </View>
    );
  }
  if (planState === "offline") {
    return (
      <View style={[styles.stage, { height }]}>
        <LayeredGroupCard
          {...shared}
          name="Your groups"
          body={<CardOfflineBody title="Couldn't load groups" detail="Check your connection" onRetry={onRetry} />}
          accessibilityLabel="Couldn't load groups. Check your connection."
        />
      </View>
    );
  }
  const openCreate = () => router.push("/group/new");
  return (
    <View style={[styles.stage, { height }]}>
      <LayeredGroupCard
        {...shared}
        name="No groups yet"
        body={<CardPrompt label="Your position" text="Start a circle" />}
        meta="Invite friends next"
        chip={{ icon: "sparkles", label: "No balance yet", color: colors.lavender }}
        accessibilityLabel="Create your first group"
        accessibilityHint="Opens the new group form"
        onPress={openCreate}
      />
      <StageFab cardHeight={card.height} onPress={openCreate} accessibilityLabel="Create a group" />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    paddingLeft: CARD.STAGE_LEFT,
    paddingTop: CARD.PAD_TOP,
  },
});
