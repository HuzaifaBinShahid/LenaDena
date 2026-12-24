import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/Toast";
import { speechUnavailableMessage, startOnDeviceSpeech, type SpeechSession } from "@/features/capture/speech";
import { usePreferences } from "@/features/preferences/PreferencesProvider";
import { useAppLock } from "@/features/security/AppLockProvider";
import { VOICE_ENABLED } from "@/lib/features";

/**
 * Fills a form field by speaking. `micFor(field)` gives the props for that field's `Input` (nothing while voice is
 * off); a second press stops. `write` receives what was heard.
 */
export function useDictation<F extends string>(write: (field: F, text: string) => void) {
  const { speechLocale } = usePreferences();
  const { runWithoutLocking } = useAppLock();
  const toast = useToast();
  const [listeningField, setListeningField] = useState<F | null>(null);
  const speech = useRef<SpeechSession | null>(null);

  useEffect(() => () => speech.current?.cancel(), []);

  const listen = async (field: F) => {
    if (listeningField) {
      speech.current?.stop();
      return;
    }
    const unavailableMessage = speechUnavailableMessage();
    if (unavailableMessage) {
      toast.info("Voice needs a development build", unavailableMessage);
      return;
    }
    let reportedError = false;
    setListeningField(field);
    // Android pauses the app for the microphone permission dialog; that must not trigger the app lock.
    const session = await runWithoutLocking(() => startOnDeviceSpeech(
      speechLocale,
      (text) => write(field, text),
      () => setListeningField(null),
      (message) => {
        reportedError = true;
        setListeningField(null);
        toast.warning("Voice input stopped", message);
      },
    ));
    if (!session) {
      setListeningField(null);
      if (!reportedError) toast.info("On-device voice unavailable", "Use the keyboard, or a development build on a device with a downloaded speech model.");
    }
    speech.current = session;
  };

  const micFor = (field: F) => (VOICE_ENABLED
    ? { trailingIcon: "mic" as const, listening: listeningField === field, onTrailingPress: () => void listen(field) }
    : {});

  return { micFor };
}
