import { Image, View } from "react-native";
import { Text } from "@/components/ui/Text";

type BrandMarkProps = {
  size?: "sm" | "md" | "lg";
  showName?: boolean;
  tone?: "light" | "dark";
};

// Tile sizes are unchanged from the original monogram, so screens keep their layout.
const sizes = {
  sm: { frame: 40, radius: 14, text: "text-lg" },
  md: { frame: 54, radius: 18, text: "text-2xl" },
  lg: { frame: 76, radius: 24, text: "text-[30px]" },
};

const TILE = require("../../../assets/brand-tile.png") as number;

/** The app-icon tile (receipt printer and dollar coin) with the optional Fairvault wordmark. */
export function BrandMark({ size = "md", showName = true, tone = "dark" }: BrandMarkProps) {
  const config = sizes[size];
  return (
    <View className="flex-row items-center gap-3">
      <Image source={TILE} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: config.frame, height: config.frame, borderRadius: config.radius }} />
      {showName ? <Text className={`${config.text} font-bold tracking-tight ${tone === "light" ? "text-white" : "text-ink"}`}>Fairvault</Text> : null}
    </View>
  );
}
