import { createElement } from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { easeOut, KNOB_TRAVEL, phase, settle, slideAt, SPLASH_COLORS, SPLASH_SLIDER, SPLASH_TIMES } from "@/components/brand/splashScene";

// The slider under the name: the knob starts on the left, slides across while the receipt prints and turns into a tick.
// Its arrow and tick are drawn here, because the icon font may not have loaded yet when the app starts.

export function SplashSlider({ clock, bottom }: { clock: SharedValue<number>; bottom: number }) {
  const pill = useAnimatedStyle(() => {
    const shown = easeOut(phase(clock.value, SPLASH_TIMES.slider));
    const done = phase(clock.value, SPLASH_TIMES.tick);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 20 }, { scale: 1 + 0.05 * Math.sin(Math.PI * done) }] };
  });
  const trail = useAnimatedStyle(() => ({ transform: [{ translateX: KNOB_TRAVEL * (slideAt(clock.value) - 1) }] }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: KNOB_TRAVEL * slideAt(clock.value) }] }));
  const arrow = useAnimatedStyle(() => {
    const gone = Math.min(1, phase(clock.value, SPLASH_TIMES.tick) * 2.4);
    return { opacity: 1 - gone, transform: [{ translateX: 8 * gone }] };
  });
  const tick = useAnimatedStyle(() => {
    const done = phase(clock.value, SPLASH_TIMES.tick);
    return { opacity: Math.min(1, done * 2.4), transform: [{ scale: 0.4 + 0.6 * settle(done, 2.4) }] };
  });

  return createElement(
    Animated.View,
    { style: [styles.pill, { bottom }, pill] },
    <View style={styles.track}>
      {CHEVRONS.map(({ left, opacity }) => (
        <View key={left} style={[styles.chevron, { left, opacity }]}>
          <Svg width={16} height={16} viewBox="0 0 24 24">
            <Path d="M9 5l7 7-7 7" fill="none" stroke={SPLASH_COLORS.tagline} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
      ))}
      {createElement(
        Animated.View,
        { style: [styles.trail, trail] },
        <LinearGradient colors={SPLASH_COLORS.trail} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.trailFill} />,
      )}
      {createElement(
        Animated.View,
        { style: [styles.knob, knob] },
        createElement(
          Animated.View,
          { style: [styles.mark, arrow] },
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Path d="M5 12h13M12.5 6l6 6-6 6" fill="none" stroke={SPLASH_COLORS.mark} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>,
        ),
        createElement(
          Animated.View,
          { style: [styles.mark, tick] },
          <Svg width={26} height={26} viewBox="0 0 24 24">
            <Path d="M5.5 12.6l4.3 4.2 8.7-9.3" fill="none" stroke={SPLASH_COLORS.mark} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>,
        ),
      )}
    </View>,
  );
}

const { width, height, knob: KNOB, inset } = SPLASH_SLIDER;
/** Faint arrows that show the way; the trail covers them as it passes. */
const CHEVRONS = [
  { left: 92, opacity: 0.75 },
  { left: 112, opacity: 0.5 },
  { left: 132, opacity: 0.28 },
];

const styles = StyleSheet.create({
  pill: {
    position: "absolute",
    alignSelf: "center",
    width,
    height,
  },
  track: {
    width,
    height,
    overflow: "hidden",
    borderRadius: height / 2,
    borderWidth: 1,
    borderColor: SPLASH_COLORS.trackEdge,
    backgroundColor: SPLASH_COLORS.track,
  },
  chevron: {
    position: "absolute",
    top: (height - 16) / 2 - 1,
  },
  trail: {
    position: "absolute",
    left: -1,
    top: -1,
    width,
    height,
  },
  trailFill: {
    flex: 1,
    borderRadius: height / 2,
  },
  knob: {
    position: "absolute",
    left: inset - 1,
    top: inset - 1,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: SPLASH_COLORS.knob,
  },
  mark: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
