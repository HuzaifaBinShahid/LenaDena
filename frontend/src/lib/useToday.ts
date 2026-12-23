import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { todayDate } from "@/lib/format";

/** Today's date, checked again each time the app comes back to the front, for screens that stay open for days. */
export function useToday(): string {
  const [today, setToday] = useState(todayDate);
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") setToday(todayDate());
    });
    return () => subscription.remove();
  }, []);
  return today;
}
