import { createContext, useContext } from "react";

/** False while the launch screen covers the app. True by default, so a component also works on its own. */
export const LaunchedContext = createContext(true);

/** Whether the launch screen has gone. Entrances and prompts on the first screen wait for it, or nobody would see them. */
export function useLaunched() {
  return useContext(LaunchedContext);
}
