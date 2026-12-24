import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AccessibilityInfo, Pressable, StyleSheet, Text as NativeText, View } from "react-native";
import * as Haptics from "expo-haptics";
import { useColorScheme } from "nativewind";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, type IconName } from "@/components/ui/Icon";
import { enqueueToast, toastDuration, type ToastOptions, type ToastRecord, type ToastTone } from "@/components/ui/toast-queue";
import { palettes, type Palette, type Scheme } from "@/theme/palettes";
import { colors } from "@/theme/tokens";

export type { ToastOptions, ToastTone } from "@/components/ui/toast-queue";

type ToastApi = {
  /** Returns the toast id for a later `dismiss(id)`. */
  show: (options: ToastOptions) => number;
  success: (title: string, message?: string) => void;
  error: (title: string, message?: string) => void;
  warning: (title: string, message?: string) => void;
  info: (title: string, message?: string) => void;
  dismiss: (id?: number) => void;
  /**
   * Called by the app lock. Becoming locked or covered clears visible toasts (they can carry names and
   * amounts); while covered for the app switcher, new toasts are dropped. Returns -1 from `show` when dropped.
   */
  setObscured: (state: { locked: boolean; covered: boolean }) => void;
};

const SWIPE_DISMISS_DISTANCE = 28;
/** Far enough above the screen's top edge to hide a tall notification and its shadow. */
const OFF_SCREEN = -280;

// Drops in quickly and settles softly, without a bounce; leaves faster.
const DROP_IN = { duration: 480, easing: Easing.bezier(0.16, 1, 0.3, 1) };
const LIFT_OUT = { duration: 240, easing: Easing.bezier(0.5, 0, 0.9, 0.4) };
const MAKE_ROOM = LinearTransition.duration(320);

const tones: Record<ToastTone, { color: "mint" | "coral" | "gold" | "violet"; icon: IconName; haptic?: Haptics.NotificationFeedbackType }> = {
  success: { color: "mint", icon: "check", haptic: Haptics.NotificationFeedbackType.Success },
  error: { color: "coral", icon: "alert-circle", haptic: Haptics.NotificationFeedbackType.Error },
  warning: { color: "gold", icon: "warning", haptic: Haptics.NotificationFeedbackType.Warning },
  info: { color: "violet", icon: "info" },
};

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id?: number) => {
    setToasts((current) => (id === undefined ? [] : current.filter((item) => item.id !== id)));
  }, []);

  const obscured = useRef({ locked: false, covered: false });

  const setObscured = useCallback((next: { locked: boolean; covered: boolean }) => {
    const becameObscured = (next.locked && !obscured.current.locked) || (next.covered && !obscured.current.covered);
    obscured.current = next;
    if (becameObscured) setToasts([]);
  }, []);

  const show = useCallback((options: ToastOptions) => {
    if (obscured.current.covered) return -1;
    const record: ToastRecord = { ...options, tone: options.tone ?? "info", id: nextId.current++ };
    setToasts((current) => enqueueToast(current, record));
    const haptic = tones[record.tone].haptic;
    if (haptic !== undefined) void Haptics.notificationAsync(haptic).catch(() => undefined);
    AccessibilityInfo.announceForAccessibility(record.message ? `${record.title}. ${record.message}` : record.title);
    return record.id;
  }, []);

  const api = useMemo<ToastApi>(() => ({
    show,
    success: (title, message) => {
      show({ title, message, tone: "success" });
    },
    error: (title, message) => {
      show({ title, message, tone: "error" });
    },
    warning: (title, message) => {
      show({ title, message, tone: "warning" });
    },
    info: (title, message) => {
      show({ title, message, tone: "info" });
    },
    dismiss,
    setObscured,
  }), [dismiss, setObscured, show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error("useToast must be used inside ToastProvider");
  return value;
}

function ToastViewport({ toasts, onDismiss }: { toasts: ToastRecord[]; onDismiss: (id: number) => void }) {
  const insets = useSafeAreaInsets();
  // The viewport sits above the ThemeProvider, so it reads the scheme NativeWind is painting (the app's appearance).
  const scheme: Scheme = useColorScheme().colorScheme === "dark" ? "dark" : "light";
  return createElement(
    View,
    {
      pointerEvents: "box-none",
      style: [STYLES[scheme].viewport, { top: insets.top + 8, left: Math.max(insets.left, 12), right: Math.max(insets.right, 12) }],
    },
    toasts.map((toast) => <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} scheme={scheme} />),
  );
}

function ToastCard({ toast, onDismiss, scheme }: { toast: ToastRecord; onDismiss: (id: number) => void; scheme: Scheme }) {
  const reduceMotion = useReducedMotion();
  const tone = tones[toast.tone];
  const c = palettes[scheme];
  const styles = STYLES[scheme];
  // One value moves the card in, with the finger, and out.
  const offset = useSharedValue(reduceMotion ? 0 : OFF_SCREEN);
  const dismissing = useSharedValue(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const remaining = useRef(toastDuration(toast));
  const startedAt = useRef(0);
  const mounted = useRef(true);

  const remove = useCallback(() => onDismiss(toast.id), [onDismiss, toast.id]);

  const close = useCallback(() => {
    if (reduceMotion) {
      remove();
      return;
    }
    dismissing.value = true;
    offset.value = withTiming(OFF_SCREEN, LIFT_OUT, (finished) => {
      if (finished) scheduleOnRN(remove);
      // A touch caught the card on its way out; hand control back to that gesture.
      else dismissing.value = false;
    });
  }, [dismissing, offset, reduceMotion, remove]);

  useEffect(() => {
    if (!reduceMotion) offset.value = withTiming(0, DROP_IN);
  }, [offset, reduceMotion]);

  const resume = useCallback(() => {
    // A tap can dismiss the toast before the gesture's finalize callback reaches the JS thread.
    if (!mounted.current) return;
    if (timer.current) clearTimeout(timer.current);
    startedAt.current = Date.now();
    timer.current = setTimeout(close, remaining.current);
  }, [close]);

  const pause = useCallback(() => {
    if (!timer.current) return;
    clearTimeout(timer.current);
    timer.current = null;
    // Leave enough time to finish reading once the finger lifts.
    remaining.current = Math.max(remaining.current - (Date.now() - startedAt.current), 1400);
  }, []);

  useEffect(() => {
    mounted.current = true;
    resume();
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [resume]);

  const swipe = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .failOffsetX([-20, 20])
    .onBegin(() => {
      scheduleOnRN(pause);
    })
    .onUpdate((event) => {
      // Follow the finger up; resist being pulled down.
      offset.value = event.translationY < 0 ? event.translationY : event.translationY * 0.18;
    })
    .onEnd((event) => {
      if (event.translationY < -SWIPE_DISMISS_DISTANCE || event.velocityY < -500) {
        dismissing.value = true;
        scheduleOnRN(close);
        return;
      }
      offset.value = withSpring(0, { damping: 24, stiffness: 260 });
    })
    .onFinalize(() => {
      if (!dismissing.value) scheduleOnRN(resume);
    });

  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: offset.value }],
  }));

  const entering = reduceMotion ? FadeIn.duration(140) : undefined;
  // Also covers a card pushed out by newer ones; one that left upwards is already out of sight.
  const exiting = FadeOut.duration(120);
  const layout = reduceMotion ? undefined : MAKE_ROOM;

  return createElement(
    Animated.View,
    { entering, exiting, layout, style: styles.slot },
    <GestureDetector gesture={swipe}>
      {createElement(
        Animated.View,
        { style: [styles.dragLayer, dragStyle] },
        createElement(
          Pressable,
          {
            onPress: close,
            accessibilityRole: "alert",
            accessibilityLiveRegion: "polite",
            accessibilityLabel: toast.message ? `${toast.title}. ${toast.message}` : toast.title,
            accessibilityHint: "Double tap to dismiss",
            style: styles.card,
          },
          createElement(View, { style: [styles.iconFrame, { backgroundColor: c[tone.color] }] }, <Icon name={tone.icon} size={24} color={onFill(tone.color, scheme)} />),
          createElement(
            View,
            { style: styles.copy },
            createElement(NativeText, { numberOfLines: 2, style: styles.title }, toast.title),
            toast.message ? createElement(NativeText, { numberOfLines: 4, style: styles.message }, toast.message) : null,
            toast.action
              ? createElement(
                Pressable,
                {
                  onPress: () => {
                    toast.action?.onPress();
                    close();
                  },
                  accessibilityRole: "button",
                  hitSlop: 6,
                  style: ({ pressed }: { pressed: boolean }) => [styles.action, pressed && styles.actionPressed],
                },
                createElement(NativeText, { style: styles.actionLabel }, toast.action.label),
                <Icon name="arrow-right" size={16} color={accent(c, scheme)} />,
              )
              : null,
          ),
        ),
      )}
    </GestureDetector>,
  );
}

/** White on the deep fills; night on the dark theme's bright ones. */
function onFill(tone: "mint" | "coral" | "gold" | "violet", scheme: Scheme) {
  return scheme === "dark" && tone !== "violet" ? colors.night : colors.white;
}

/** Violet text is too dim on the dark theme's card. */
function accent(c: Palette, scheme: Scheme) {
  return scheme === "dark" ? c.lavender : c.violet;
}

const createStyles = (c: Palette, scheme: Scheme) => StyleSheet.create({
  viewport: {
    position: "absolute",
    // Highest layer on both platforms (Android orders siblings by elevation): above the lock screen and splash.
    zIndex: 1000,
    elevation: 100,
    alignItems: "center",
    gap: 8,
  },
  slot: {
    width: "100%",
    maxWidth: 440,
  },
  dragLayer: {
    width: "100%",
  },
  card: {
    minHeight: 76,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 26,
    borderWidth: 1,
    // Shadows vanish on dark screens, so the edge has to lift the card there.
    borderColor: scheme === "dark" ? "rgba(181,165,255,0.3)" : c.line,
    backgroundColor: scheme === "dark" ? c.surface : c.raised,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: colors.night,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: scheme === "dark" ? 0.5 : 0.2,
    shadowRadius: 28,
    elevation: 14,
  },
  iconFrame: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 13,
  },
  copy: {
    minWidth: 0,
    flex: 1,
  },
  title: {
    color: c.ink,
    fontFamily: "Manrope_700Bold",
    fontSize: 17,
    lineHeight: 23,
  },
  message: {
    marginTop: 2,
    color: c.inkSoft,
    fontFamily: "Manrope_500Medium",
    fontSize: 15.5,
    lineHeight: 21,
  },
  action: {
    marginTop: 10,
    alignSelf: "flex-start",
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 13,
    backgroundColor: c.violetSoft,
    paddingHorizontal: 14,
  },
  actionPressed: {
    opacity: 0.7,
  },
  actionLabel: {
    color: accent(c, scheme),
    fontFamily: "Manrope_700Bold",
    fontSize: 15,
  },
});

const STYLES = { light: createStyles(palettes.light, "light"), dark: createStyles(palettes.dark, "dark") };
