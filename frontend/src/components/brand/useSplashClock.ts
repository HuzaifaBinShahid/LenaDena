import { useCallback, useEffect } from "react";
import { useFrameCallback, useSharedValue } from "react-native-reanimated";
import { maySplashStart, nextSplashTime, SPLASH_MAX_STEP } from "@/components/brand/splashScene";

/**
 * The launch clock, in milliseconds. It counts the frames the phone really draws instead of the time on the wall: a phone
 * that is busy starting the app then plays the animation a little slower. With a normal timer it would be over, unseen.
 */
export function useSplashClock(running: boolean, startsAt = 0) {
  const clock = useSharedValue(startsAt);
  const started = useSharedValue(false);
  const quickFrames = useSharedValue(0);
  const waited = useSharedValue(0);

  const onFrame = useCallback(({ timeSincePreviousFrame }: { timeSincePreviousFrame: number | null }) => {
    "worklet";
    const since = timeSincePreviousFrame ?? 0;
    if (started.value) {
      clock.value = nextSplashTime(clock.value, since);
      return;
    }
    quickFrames.value = since <= SPLASH_MAX_STEP ? quickFrames.value + 1 : 0;
    waited.value += since;
    started.value = maySplashStart(quickFrames.value, waited.value);
  }, [clock, quickFrames, started, waited]);

  const frames = useFrameCallback(onFrame, false);
  useEffect(() => {
    if (!running) return;
    frames.setActive(true);
    return () => frames.setActive(false);
  }, [frames, running]);

  return clock;
}
