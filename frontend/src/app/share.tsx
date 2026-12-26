import { useEffect, useMemo } from "react";
import { Image, View } from "react-native";
import { Text } from "@/components/ui/Text";
import { router } from "expo-router";
import { useIncomingShare } from "expo-sharing";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Screen } from "@/components/ui/Screen";
import { Icon } from "@/components/ui/Icon";
import { Spinner } from "@/components/ui/Spinner";
import { useToast } from "@/components/ui/Toast";
import { useTheme } from "@/theme/ThemeProvider";
import { goHome } from "@/features/navigation/goHome";

export default function ShareScreen() {
  const { resolvedSharedPayloads, isResolving, error, clearSharedPayloads } = useIncomingShare();
  const toast = useToast();
  const { colors: c, isDark } = useTheme();
  const image = useMemo(() => resolvedSharedPayloads.find((payload) => payload.contentType === "image" && payload.contentUri), [resolvedSharedPayloads]);

  useEffect(() => {
    if (error) toast.error("Couldn't import the photo", error.message);
  }, [error, toast]);

  const continueToExpense = () => {
    if (!image?.contentUri) {
      return;
    }
    clearSharedPayloads();
    router.replace({ pathname: "/expense/new", params: { receiptUri: image.contentUri } });
  };

  return (
    <Screen>
      <PageHeader title="Import receipt" subtitle="Shared from WhatsApp or another app" />
      {isResolving ? <Spinner size="large" centered /> : null}
      {!isResolving && image?.contentUri ? (
        <View className="gap-6">
          {/* The light well stays gray-100; in dark a grey well would glow, so it is the themed surface with a hairline ring. */}
          <Image source={{ uri: image.contentUri }} className={`h-80 w-full rounded-card ${isDark ? "border border-line bg-surface" : "bg-gray-100"}`} resizeMode="contain" />
          <View className="flex-row items-start gap-3 px-1">
            <Icon name="lock-closed" size={17} color={c.slate} />
            <Text className="flex-1 text-[13px] leading-5 text-slate">Only this image was received, never the chat, contacts or conversation name. Nothing uploads until you save the expense.</Text>
          </View>
          <Button label="Choose group and scan" icon="arrow-right" iconSide="right" size="lg" fullWidth onPress={continueToExpense} />
          <Button label="Discard" icon="trash-2" variant="ghost" fullWidth onPress={() => { clearSharedPayloads(); goHome(); }} />
        </View>
      ) : null}
      {!isResolving && !image ? (
        <View className="rounded-card border border-line bg-raised p-6">
          <Text className="text-lg font-bold text-ink">No shared image found</Text>
          <Text className="mt-2 text-sm leading-5 text-slate">Open a receipt in WhatsApp, tap Share, and choose Fairvault. You can also choose a receipt from Add expense.</Text>
          <View className="mt-5"><Button label="Add expense" icon="plus" onPress={() => router.replace("/expense/new")} /></View>
        </View>
      ) : null}
    </Screen>
  );
}
