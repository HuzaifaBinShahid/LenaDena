import "../../global.css";
import { Manrope_400Regular } from "@expo-google-fonts/manrope/400Regular";
import { Manrope_500Medium } from "@expo-google-fonts/manrope/500Medium";
import { Manrope_600SemiBold } from "@expo-google-fonts/manrope/600SemiBold";
import { Manrope_700Bold } from "@expo-google-fonts/manrope/700Bold";
import { Manrope_800ExtraBold } from "@expo-google-fonts/manrope/800ExtraBold";
import { useFonts } from "expo-font";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { Stack, usePathname, useRouter, type Href } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { AuthProvider, useAuth } from "@/features/auth/AuthProvider";
import { LedgerProvider } from "@/features/ledger/LedgerProvider";
import { LaunchedContext, useLaunched } from "@/components/brand/launch";
import { SplashTransition } from "@/components/brand/SplashTransition";
import { PreferencesProvider } from "@/features/preferences/PreferencesProvider";
import { PushBridge } from "@/features/push/PushBridge";
import { AppLockProvider } from "@/features/security/AppLockProvider";
import { ToastProvider } from "@/components/ui/Toast";
import { resetDateFormatters } from "@/lib/format";
import { useTheme } from "@/theme/ThemeProvider";
import { colors } from "@/theme/tokens";

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
// The phone's still splash goes at once: its slow fade used to cover the start of the launch animation.
SplashScreen.setOptions({ duration: 0, fade: false });

/**
 * playing: only the launch animation is drawn, while the account and the balances load.
 * opening: it has played and stands still, and the first screen is put up behind it.
 * open: it has gone.
 * Building a screen keeps the phone too busy to draw anything else, so doing both at once hid the animation.
 */
type Launch = "playing" | "opening" | "open";

export default function RootLayout() {
  const [launch, setLaunch] = useState<Launch>("playing");
  const [screenReady, setScreenReady] = useState(false);
  const openScreens = useCallback(() => setLaunch((now) => (now === "playing" ? "opening" : now)), []);
  const markScreenReady = useCallback(() => setScreenReady(true), []);
  const finishLaunch = useCallback(() => setLaunch("open"), []);
  const nativeSplashHidden = useRef(false);
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  // The launch animation mounts beneath the native splash and asks for it to go once its own first picture is drawn.
  // It starts to move only after that, so none of it is missed.
  const hideNativeSplash = useCallback(() => {
    if (nativeSplashHidden.current) return;
    nativeSplashHidden.current = true;
    void SplashScreen.hideAsync().catch(() => undefined);
  }, []);

  // The phone's language or time zone may have changed while the app was in the background.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") resetDateFormatters();
    });
    return () => subscription.remove();
  }, []);

  if (!fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        {/* Avoid a keyboard-preload flash competing with the launch splash. */}
        <KeyboardProvider preload={false}>
          <ToastProvider>
            <LaunchedContext.Provider value={launch === "open"}>
              <PreferencesProvider>
                <AuthProvider>
                  <LedgerProvider>
                    <AppLockProvider canPrompt={launch === "open"}>
                      {launch === "playing" ? null : <Screens onReady={markScreenReady} />}
                    </AppLockProvider>
                  </LedgerProvider>
                </AuthProvider>
              </PreferencesProvider>
            </LaunchedContext.Provider>
            {launch === "open" ? null : (
              <SplashTransition onReady={hideNativeSplash} onStill={openScreens} screenReady={screenReady} onFinish={finishLaunch} />
            )}
          </ToastProvider>
        </KeyboardProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** Everything that needs the router. `onReady` is called once the first screen has been drawn. */
function Screens({ onReady }: { onReady: () => void }) {
  const { configured, ready, recovering, session } = useAuth();
  const launched = useLaunched();
  const pathname = usePathname();
  // Signed out, the home route only sends on to the sign-in screen; a reset link leads to the new password. Wait for those.
  const passingThrough = recovering ? pathname !== "/reset-password" : !session && pathname === "/";
  const settled = !configured || (ready && !passingThrough);
  useEffect(() => {
    if (!settled) return;
    let next = requestAnimationFrame(() => {
      next = requestAnimationFrame(onReady);
    });
    return () => cancelAnimationFrame(next);
  }, [onReady, settled]);

  return (
    <>
      <StatusBar style={launched ? "auto" : "light"} />
      <RecoveryRedirect />
      <PushBridge />
      <ThemedStack />
    </>
  );
}

/** A password-reset link signs the person in, but they must choose a new password before anything else. */
function RecoveryRedirect() {
  const { recovering } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (recovering && pathname !== "/reset-password") router.replace("/reset-password" as Href);
  }, [pathname, recovering, router]);
  return null;
}

/** Screen transitions paint the theme canvas, so dark mode never flashes a light frame between routes. */
function ThemedStack() {
  const { colors: theme } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, animation: "fade_from_bottom", contentStyle: { backgroundColor: theme.canvas } }}>
      <Stack.Screen name="auth" options={{ animation: "fade", contentStyle: { backgroundColor: colors.night } }} />
      <Stack.Screen name="reset-password" options={{ animation: "fade", gestureEnabled: false, contentStyle: { backgroundColor: colors.night } }} />
    </Stack>
  );
}
