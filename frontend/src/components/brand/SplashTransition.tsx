import { createElement, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text as NativeText, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { SplashCoin, SplashPrinter, SPLASH_PICTURES, STAGE } from "@/components/brand/SplashPrinter";
import {
  bottomWaves,
  COPY_TOP,
  droppingCoin,
  easeInOut,
  easeOut,
  phase,
  SPLASH_COLORS,
  SPLASH_NAME,
  SPLASH_TAGLINE,
  SPLASH_TIMES,
  splashLayout,
} from "@/components/brand/splashScene";
import { SplashSlider } from "@/components/brand/SplashSlider";
import { useSplashClock } from "@/components/brand/useSplashClock";

// The launch screen: a gold Fairvault coin drops into a printer, the slider slides across while the receipt prints, the
// coin comes back and the name rises.
//
// The phone shows its own still first (the same coin on the same colour). Nothing here moves until that still is gone and
// the phone draws quickly, so the coin simply starts to turn. The app's screens are put up only once nothing moves any more
// (`onStill`): building them keeps the phone too busy to draw an animation at the same time.
//
// Under reduced motion the finished picture fades in over the coin. Only the slider still slides, as a progress bar would.

type SplashTransitionProps = {
  /** All pictures are there: the phone's own still may go. */
  onReady: () => void;
  /** The animation has played and stands still. */
  onStill: () => void;
  /** The first screen is drawn behind the launch screen, which may leave now. */
  screenReady: boolean;
  onFinish: () => void;
};

const EXIT_MS = 320;
/** Start anyway when a picture never reports that it has loaded. */
const LOAD_LIMIT_MS = 1500;
/** Leave anyway when the first screen takes this much longer than the animation. */
const SCREEN_LIMIT_MS = 1500;
/** Whatever happens, the launch screen never stays longer than this. */
const LAUNCH_LIMIT_MS = 9000;

type Clock = SharedValue<number>;

function Letter({ clock, index, character }: { clock: Clock; index: number; character: string }) {
  const style = useAnimatedStyle(() => {
    const [start, length] = SPLASH_TIMES.name;
    const shown = easeOut(phase(clock.value, [start + index * SPLASH_TIMES.letterStep, length]));
    return { transform: [{ translateY: (1 - shown) * 78 }] };
  });
  return createElement(Animated.View, { style }, createElement(NativeText, { allowFontScaling: false, style: styles.letter }, character));
}

export function SplashTransition({ onReady, onStill, screenReady, onFinish }: SplashTransitionProps) {
  // Read once at mount.
  const reduceMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const layout = useMemo(() => splashLayout(height, insets.top, insets.bottom), [height, insets.bottom, insets.top]);
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState(false);
  const clock = useSplashClock(playing, reduceMotion ? SPLASH_TIMES.calm[0] : 0);
  const end = useSharedValue<number>(SPLASH_TIMES.still);
  /** Moves everything but the slider. */
  const scene = reduceMotion ? end : clock;
  const exit = useSharedValue(0);
  const loaded = useRef(0);
  const announced = useRef(false);
  const finished = useRef(false);

  const announce = useCallback(() => {
    if (announced.current) return;
    announced.current = true;
    // One frame later the pictures have really been drawn.
    requestAnimationFrame(() => {
      onReady();
      setPlaying(true);
    });
  }, [onReady]);

  const countPicture = useCallback(() => {
    loaded.current += 1;
    if (loaded.current >= SPLASH_PICTURES) announce();
  }, [announce]);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onFinish();
  }, [onFinish]);

  useEffect(() => {
    const limit = setTimeout(announce, LOAD_LIMIT_MS);
    return () => clearTimeout(limit);
  }, [announce]);

  useEffect(() => {
    if (!playing) return;
    const limit = setTimeout(finish, LAUNCH_LIMIT_MS);
    return () => clearTimeout(limit);
  }, [finish, playing]);

  useAnimatedReaction(
    () => clock.value >= SPLASH_TIMES.still,
    (still, before) => {
      if (still && !before) scheduleOnRN(onStill);
    },
  );
  useAnimatedReaction(
    () => clock.value >= SPLASH_TIMES.leave,
    (played, before) => {
      if (played && !before) scheduleOnRN(setSeen, true);
    },
  );

  useEffect(() => {
    if (!seen) return;
    const wait = setTimeout(() => {
      exit.value = withTiming(1, { duration: EXIT_MS, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.Never }, (done) => {
        if (done) scheduleOnRN(finish);
      });
    }, screenReady ? 0 : SCREEN_LIMIT_MS);
    return () => clearTimeout(wait);
  }, [exit, finish, screenReady, seen]);

  const overlay = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));
  const picture = useAnimatedStyle(() => ({ opacity: reduceMotion ? phase(clock.value, SPLASH_TIMES.calm) : 1 }));
  const firstCoin = useAnimatedStyle(() => ({ opacity: 1 - phase(clock.value, SPLASH_TIMES.calm) }));
  const sky = useAnimatedStyle(() => ({ opacity: phase(scene.value, SPLASH_TIMES.sky) }));
  const waves = useAnimatedStyle(() => {
    const shown = easeOut(phase(scene.value, [SPLASH_TIMES.sky[0], SPLASH_TIMES.still]));
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 40 }] };
  });
  const stage = useAnimatedStyle(() => {
    const moved = easeInOut(phase(scene.value, SPLASH_TIMES.glide));
    return { transform: [{ translateY: layout.lift * moved }, { scale: 1 + (layout.scale - 1) * moved }] };
  });
  const tagline = useAnimatedStyle(() => {
    const shown = easeOut(phase(scene.value, SPLASH_TIMES.tagline));
    return { opacity: shown, transform: [{ translateY: (1 - shown) * 8 }] };
  });

  return createElement(
    Animated.View,
    {
      // Takes the taps: nobody should press a button they can't see.
      pointerEvents: "auto",
      accessibilityElementsHidden: true,
      importantForAccessibility: "no-hide-descendants",
      "aria-hidden": true,
      style: [styles.overlay, overlay],
    },
    <StatusBar style="light" />,
    createElement(
      Animated.View,
      { style: [StyleSheet.absoluteFill, picture] },
      createElement(
        Animated.View,
        { style: [StyleSheet.absoluteFill, sky] },
        <LinearGradient colors={SPLASH_COLORS.sky} locations={SPLASH_COLORS.skyStops} style={StyleSheet.absoluteFill} />,
      ),
      createElement(
        Animated.View,
        { style: [styles.waves, waves] },
        <Svg width="100%" height="100%" viewBox="0 0 400 110" preserveAspectRatio="none">
          {WAVES.map((d, index) => <Path key={d} d={d} fill="none" stroke={SPLASH_COLORS.waves[index % 2]} strokeOpacity={0.3} strokeWidth={0.7} />)}
        </Svg>,
      ),
      createElement(
        Animated.View,
        { style: [styles.stage, stage] },
        <SplashPrinter clock={scene} onPicture={countPicture} />,
        createElement(
          Animated.View,
          { style: styles.name },
          [...SPLASH_NAME].map((character, index) => <Letter key={index} clock={scene} index={index} character={character} />),
        ),
        createElement(
          Animated.View,
          { style: [styles.tagline, tagline] },
          createElement(NativeText, { allowFontScaling: false, style: styles.taglineText }, SPLASH_TAGLINE),
        ),
      ),
      <SplashSlider clock={clock} bottom={layout.sliderBottom} />,
    ),
    reduceMotion ? createElement(Animated.View, { style: [styles.stage, firstCoin] }, <FirstCoin />) : null,
  );
}

/** The coin as the phone's own still shows it. */
function FirstCoin() {
  const start = useSharedValue(0);
  return <SplashCoin clock={start} pose={droppingCoin} onPicture={ignore} />;
}

function ignore() {}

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
    backgroundColor: SPLASH_COLORS.background,
  },
  // Placed from the middle of the screen, where the phone puts its still coin. A fixed size keeps both coins equal.
  stage: {
    position: "absolute",
    left: "50%",
    top: "50%",
    width: STAGE.width,
    height: STAGE.height,
    marginLeft: -STAGE.width / 2,
    marginTop: -STAGE.height / 2,
  },
  name: {
    position: "absolute",
    left: 0,
    right: 0,
    top: STAGE.height / 2 + COPY_TOP,
    height: 72,
    flexDirection: "row",
    justifyContent: "center",
    overflow: "hidden",
  },
  letter: {
    color: SPLASH_COLORS.name,
    fontFamily: "Manrope_800ExtraBold",
    fontSize: 54,
    lineHeight: 70,
    letterSpacing: -1.4,
  },
  tagline: {
    position: "absolute",
    left: 0,
    right: 0,
    top: STAGE.height / 2 + COPY_TOP + 80,
    alignItems: "center",
  },
  taglineText: {
    color: SPLASH_COLORS.tagline,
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
