import { createElement, useId } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import {
  coinPicture,
  droppingCoin,
  easeOut,
  phase,
  printerSquash,
  receiptAt,
  returningCoin,
  settle,
  SLOT_LINE,
  SPLASH_ART,
  SPLASH_COIN,
  SPLASH_COLORS,
  SPLASH_TIMES,
  type CoinPose,
} from "@/components/brand/splashScene";

// The launch scene: a coin drops into a printer, the receipt comes out, the coin springs back. Every part is a small
// picture that is only moved, turned or faded, so the phone draws it smoothly while the app starts.

type Clock = SharedValue<number>;
type Place = { x: number; y: number; width: number; height: number };

/** The scene's own box. Its middle is the middle of the coin at the start. */
export const STAGE = { width: 400, height: 640 } as const;

const PICTURES = {
  rosette: require("../../../assets/splash/rosette.webp") as number,
  ground: require("../../../assets/splash/ground.webp") as number,
  printer: require("../../../assets/splash/printer.webp") as number,
  front: require("../../../assets/splash/front.webp") as number,
  receipt: require("../../../assets/splash/receipt.webp") as number,
  coinShade: require("../../../assets/splash/coin-shade.webp") as number,
  coins: require("../../../assets/splash/coins.webp") as number,
};

/** How many pictures report through `onPicture` (the coin is shown twice). */
export const SPLASH_PICTURES = Object.keys(PICTURES).length + 1;

function at({ x, y, width, height }: Place) {
  return { position: "absolute" as const, left: STAGE.width / 2 + x, top: STAGE.height / 2 + y, width, height };
}

function Picture({ source, onPicture }: { source: number; onPicture: () => void }) {
  return <Image source={source} style={StyleSheet.absoluteFill} contentFit="fill" onLoad={onPicture} onError={onPicture} />;
}

/** One coin from the sheet: the sheet slides behind a window that is one coin wide. */
export function SplashCoin({ clock, pose, onPicture }: { clock: Clock; pose: (clock: number) => CoinPose; onPicture: () => void }) {
  const placed = useAnimatedStyle(() => {
    const { x, y, scale, tilt, opacity } = pose(clock.value);
    return { opacity, transform: [{ translateX: x }, { translateY: y }, { rotate: `${tilt}deg` }, { scale }] };
  });
  const turned = useAnimatedStyle(() => {
    const picture = coinPicture(pose(clock.value).turn);
    const column = picture % SPLASH_COIN.columns;
    return { transform: [{ translateX: -column * SPLASH_COIN.cell }, { translateY: (-(picture - column) / SPLASH_COIN.columns) * SPLASH_COIN.cell }] };
  });
  return createElement(
    Animated.View,
    { style: [styles.coin, placed] },
    createElement(Animated.View, { style: [styles.coinSheet, turned] }, <Picture source={PICTURES.coins} onPicture={onPicture} />),
  );
}

export function SplashPrinter({ clock, onPicture }: { clock: Clock; onPicture: () => void }) {
  const glowId = `splash-glow-${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;

  const backdrop = useAnimatedStyle(() => {
    const shown = easeOut(phase(clock.value, [0, SPLASH_TIMES.still]));
    return { opacity: Math.min(1, shown * 1.6), transform: [{ rotate: `${(shown - 1) * 40}deg` }, { scale: 0.86 + 0.14 * shown }] };
  });
  const glow = useAnimatedStyle(() => ({ opacity: phase(clock.value, SPLASH_TIMES.sky) }));
  const printer = useAnimatedStyle(() => {
    const part = phase(clock.value, SPLASH_TIMES.printer);
    const squash = printerSquash(clock.value);
    return {
      opacity: Math.min(1, part * 3),
      // Squashed from its foot: what is lost at the top is taken off the height only.
      transform: [{ translateY: 150 * (1 - settle(part, 1.1)) + ((1 - squash) * SPLASH_ART.printer.height) / 2 }, { scaleY: squash }],
    };
  });
  const ground = useAnimatedStyle(() => ({ opacity: easeOut(phase(clock.value, SPLASH_TIMES.printer)) }));
  const receipt = useAnimatedStyle(() => {
    const { y, opacity } = receiptAt(clock.value);
    return { opacity, transform: [{ translateY: y }] };
  });
  const coinShade = useAnimatedStyle(() => ({ opacity: easeOut(phase(clock.value, SPLASH_TIMES.coinBack)) }));

  return (
    <>
      {createElement(
        Animated.View,
        { style: [at(GLOW), glow] },
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
              <Stop offset="0" stopColor={SPLASH_COLORS.glow} stopOpacity={0.5} />
              <Stop offset="0.55" stopColor={SPLASH_COLORS.glow} stopOpacity={0.14} />
              <Stop offset="1" stopColor={SPLASH_COLORS.glow} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${glowId})`} />
        </Svg>,
      )}
      {createElement(Animated.View, { style: [at(SPLASH_ART.rosette), backdrop] }, <Picture source={PICTURES.rosette} onPicture={onPicture} />)}
      {createElement(Animated.View, { style: [at(SPLASH_ART.ground), ground] }, <Picture source={PICTURES.ground} onPicture={onPicture} />)}
      {createElement(Animated.View, { style: [at(SPLASH_ART.printer), printer] }, <Picture source={PICTURES.printer} onPicture={onPicture} />)}
      <SplashCoin clock={clock} pose={droppingCoin} onPicture={onPicture} />
      {/* The receipt slides up inside a window that ends in the slot; the printer's front hides the rest. */}
      <View style={[at({ ...SPLASH_ART.receipt, height: SLOT_LINE - SPLASH_ART.receipt.y }), styles.clip]}>
        {createElement(Animated.View, { style: [styles.receipt, receipt] }, <Picture source={PICTURES.receipt} onPicture={onPicture} />)}
      </View>
      {createElement(Animated.View, { style: [at(SPLASH_ART.printer), printer] }, <Picture source={PICTURES.front} onPicture={onPicture} />)}
      {createElement(Animated.View, { style: [at(SPLASH_ART.coinShade), coinShade] }, <Picture source={PICTURES.coinShade} onPicture={onPicture} />)}
      <SplashCoin clock={clock} pose={returningCoin} onPicture={onPicture} />
    </>
  );
}

const GLOW: Place = { x: -260, y: -290, width: 520, height: 520 };
const HALF_CELL = SPLASH_COIN.cell / 2;

const styles = StyleSheet.create({
  clip: {
    overflow: "hidden",
  },
  receipt: {
    width: SPLASH_ART.receipt.width,
    height: SPLASH_ART.receipt.height,
  },
  coin: {
    ...at({ x: -HALF_CELL, y: -HALF_CELL, width: SPLASH_COIN.cell, height: SPLASH_COIN.cell }),
    overflow: "hidden",
  },
  coinSheet: {
    width: SPLASH_COIN.cell * SPLASH_COIN.columns,
    height: SPLASH_COIN.cell * Math.ceil(SPLASH_COIN.turns.length / SPLASH_COIN.columns),
  },
});
