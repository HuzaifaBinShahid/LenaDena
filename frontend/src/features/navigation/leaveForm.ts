import { router } from "expo-router";

/** Back to where the form was opened from, or Home when it was opened directly. */
export function leaveForm() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
