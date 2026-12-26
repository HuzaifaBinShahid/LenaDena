import { createElement, useCallback, useEffect, useRef, useState } from "react";
import { Platform, StyleSheet, Text as NativeText, View } from "react-native";
import { Image } from "expo-image";
import { StatusBar } from "expo-status-bar";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { bottomWaves, SPLASH_ART, SPLASH_NAME, SPLASH_TAGLINE, SPLASH_TIMES } from "@/components/brand/splashScene";
import { motion } from "@/theme/tokens";

// Launch splash: a dollar coin drops into a printer, the receipt prints, the coin comes back and the name rises.
// The 3D scene is a pre-rendered animation (assets/splash); the name, tagline and waves are drawn here so they stay sharp.
//
// The phone shows its own still splash first (a coin on the same mint). Nothing here moves until that still is gone,
// and our first picture is the same coin at the same size and place, so the coin simply starts to spin.

type SplashTransitionProps = {
  /** Our first picture is on screen: the phone's own still splash may go. */
  onReady: () => void;
  onFinish: () => void;
};

const EXIT_MS = 380;
/** The phone's still splash leaves within a frame or two of `onReady`. */
const HANDOVER_MS = 60;
/** Start anyway when a picture never reports that it has loaded. */
const LOAD_LIMIT_MS = 1500;
const REDUCED_HOLD_MS = 1100;

const FIRST = require("../../../assets/splash/first.webp") as number;
const SCENE = require("../../../assets/splash/scene.webp") as number;
const LAST = require("../../../assets/splash/last.webp") as number;
/** Browsers play an animated picture as soon as it is mounted, so there it is mounted only when the clock starts. */
const canPause = Platform.OS !== "web";

function outCubic(value: number) {
  "worklet";
  const rest = 1 - Math.min(1, Math.max(0, value));
  return 1 - rest * rest * rest;
}

function Letter({ clock, index, character }: { clock: SharedValue<number>; index: number; character: string }) {
  const style = useAnimatedStyle(() => {
    const shown = outCubic((clock.value - SPLASH_TIMES.name - index * SPLASH_TIMES.letterStep) / SPLASH_TIMES.letter);
    return { transform: [{ translateY: (1 - shown) * 78 }] };
  });
  return createElement(Animated.View, { style }, createElement(NativeText, { allowFontScaling: false, style: styles.letter }, character));
}

export function SplashTransition({ onReady, onFinish }: SplashTransitionProps) {
  // Read once at mount. Under reduced motion the first picture is already the finished scene.
  const reduceMotion = useReducedMotion();
  const clock = useSharedValue(reduceMotion ? motion.splash : 0);
  const exit = useSharedValue(0);
  const scene = useRef<Image>(null);
  const loaded = useRef({ still: false, scene: !canPause || reduceMotion });
  const announced = useRef(false);
  const finished = useRef(false);
  const [playing, setPlaying] = useState(false);

  const announce = useCallback(() => {
    if (announced.current) return;
    announced.current = true;
    // One frame later the picture has really been drawn.
    requestAnimationFrame(() => {
      onReady();
      setTimeout(() => setPlaying(true), HANDOVER_MS);
    });
  }, [onReady]);

  const markLoaded = useCallback((picture: "still" | "scene") => {
    loaded.current[picture] = true;
    if (loaded.current.still && loaded.current.scene) announce();
  }, [announce]);

  useEffect(() => {
    const limit = setTimeout(announce, LOAD_LIMIT_MS);
    return () => clearTimeout(limit);
  }, [announce]);

  useEffect(() => {
    if (!playing) return;
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onFinish();
    };
    const visible = reduceMotion ? REDUCED_HOLD_MS : motion.splash - EXIT_MS;
    if (!reduceMotion) {
      if (canPause) void scene.current?.startAnimating().catch(() => undefined);
      clock.value = withTiming(motion.splash, { duration: motion.splash, easing: Easing.linear });
    }
    exit.value = withDelay(visible, withTiming(1, { duration: EXIT_MS, easing: Easing.inOut(Easing.cubic) }, (done) => {
      if (done) scheduleOnRN(finish);
    }));
    // Safety net: if the UI-thread callback never lands (backgrounded launch, dropped frames), still hand over.
    const fallback = setTimeout(finish, visible + EXIT_MS + 800);
    return () => {
      clearTimeout(fallback);
      cancelAnimation(clock);
      cancelAnimation(exit);
    };
  }, [clock, exit, onFinish, playing, reduceMotion]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  // The finished still takes over once the animation has ended, whatever the player does with its last picture.
  const lastStyle = useAnimatedStyle(() => ({ opacity: clock.value >= SPLASH_TIMES.sceneEnd ? 1 : 0 }));
  const taglineStyle = useAnimatedStyle(() => {
    const shown = outCubic((clock.value - SPLASH_TIMES.tagline) / 400);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 8 }] };
  });
  const wavesStyle = useAnimatedStyle(() => {
    const shown = outCubic((clock.value - SPLASH_TIMES.waves) / 1200);
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 36 }] };
  });

  const picture = { style: StyleSheet.absoluteFill, contentFit: "fill" as const, allowDownscaling: false };

  return createElement(
    Animated.View,
    {
      pointerEvents: "none",
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
      "aria-hidden": true,
      style: [styles.overlay, overlayStyle],
    },
    <StatusBar style="dark" />,
    createElement(
      Animated.View,
      { style: [styles.waves, wavesStyle] },
      <Svg width="100%" height="100%" viewBox="0 0 400 110" preserveAspectRatio="none">
        {WAVES.map((d, index) => <Path key={d} d={d} fill="none" stroke={index % 2 ? "#C0C8EC" : "#A8E1CC"} strokeOpacity={0.6} strokeWidth={0.7} />)}
      </Svg>,
    ),
    <View style={styles.art}>
      <Image {...picture} source={reduceMotion ? LAST : FIRST} onLoad={() => markLoaded("still")} onError={() => markLoaded("still")} />
      {!reduceMotion && (canPause || playing) ? (
        <Image {...picture} ref={scene} source={SCENE} autoplay={!canPause} onLoad={() => markLoaded("scene")} onError={() => markLoaded("scene")} />
      ) : null}
      {createElement(Animated.View, { style: [StyleSheet.absoluteFill, lastStyle] }, <Image {...picture} source={LAST} />)}
    </View>,
    <View style={styles.copy}>
      <View style={styles.name}>
        {[...SPLASH_NAME].map((character, index) => <Letter key={index} clock={clock} index={index} character={character} />)}
      </View>
      {createElement(
        Animated.View,
        { style: taglineStyle },
        createElement(NativeText, { allowFontScaling: false, style: styles.tagline }, SPLASH_TAGLINE),
      )}
    </View>,
  );
}

const WAVES = bottomWaves();

const styles = StyleSheet.create({
  overlay: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    // Above the app lock (45) so launch reads splash -> lock; below toasts.
    zIndex: 50,
    elevation: 50,
    overflow: "hidden",
    // The same mint as the phone's own still splash (app.config.ts).
    backgroundColor: SPLASH_ART.background,
  },
  // Placed from the middle of the screen, where the phone puts its still coin. A fixed size keeps both coins equal.
  art: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: SPLASH_ART.width,
    height: SPLASH_ART.height,
    marginLeft: -SPLASH_ART.coinX,
    marginTop: -SPLASH_ART.coinY,
  },
  copy: {
    position: "absolute",
    left: 0,
    right: 0,
    top: "50%",
    marginTop: SPLASH_ART.copyBelowCoin,
    alignItems: "center",
  },
  name: {
    flexDirection: "row",
    height: 72,
    overflow: "hidden",
  },
  letter: {
    color: "#1A1037",
    fontFamily: "Manrope_800ExtraBold",
    fontSize: 54,
    lineHeight: 70,
    letterSpacing: -1.4,
  },
  tagline: {
    marginTop: 8,
    color: "#2D5A4C",
    fontFamily: "Manrope_700Bold",
    fontSize: 16.5,
    lineHeight: 24,
    textAlign: "center",
  },
  waves: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 120,
  },
});
