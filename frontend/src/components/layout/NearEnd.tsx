import { createContext, startTransition, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { FIRST_ROWS, isNearEnd, ROWS_PER_PART, type ScrollPosition } from "@/lib/growingList";

type Listener = () => void;
export type NearEnd = { subscribe: (listener: Listener) => () => void };

/** Tells long lists inside a scroll view that its end is close. */
export const NearEndContext = createContext<NearEnd | null>(null);

/** Props to spread on a scroll view, and the value for `NearEndContext` around its content. */
export function useNearEndSource() {
  const position = useRef<ScrollPosition>({ offset: 0, viewport: 0, content: 0 });
  const listeners = useRef(new Set<Listener>());

  const update = useCallback((change: Partial<ScrollPosition>) => {
    position.current = { ...position.current, ...change };
    if (isNearEnd(position.current)) for (const listener of listeners.current) listener();
  }, []);

  const scrollProps = useMemo(() => ({
    scrollEventThrottle: 64,
    onScroll: ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) =>
      update({ offset: nativeEvent.contentOffset.y, viewport: nativeEvent.layoutMeasurement.height, content: nativeEvent.contentSize.height }),
    onLayout: ({ nativeEvent }: LayoutChangeEvent) => update({ viewport: nativeEvent.layout.height }),
    // Also covers a part that is too short to scroll.
    onContentSizeChange: (_width: number, height: number) => update({ content: height }),
  }), [update]);

  const nearEnd = useMemo<NearEnd>(() => ({
    subscribe: (listener) => {
      listeners.current.add(listener);
      return () => { listeners.current.delete(listener); };
    },
  }), []);

  return { scrollProps, nearEnd };
}

/**
 * How many of `total` rows to draw now. Starts again from the first part when `listKey` changes (another filter,
 * another person). `showMore` is for a button, the way forward if the scroll never reports its position.
 */
export function useGrowingCount(total: number, listKey: string) {
  const nearEnd = useContext(NearEndContext);
  const [state, setState] = useState({ listKey, count: FIRST_ROWS });
  const count = state.listKey === listKey ? state.count : FIRST_ROWS;
  // Grows from what is on screen, so several scroll events before the next draw still add one part.
  const drawn = useRef({ listKey, count });
  useEffect(() => { drawn.current = { listKey, count }; }, [count, listKey]);

  const showMore = useCallback(() => {
    const next = { listKey: drawn.current.listKey, count: drawn.current.count + ROWS_PER_PART };
    startTransition(() => setState(next));
  }, []);

  const hasMore = count < total;
  useEffect(() => (hasMore && nearEnd ? nearEnd.subscribe(showMore) : undefined), [hasMore, nearEnd, showMore]);

  return { count, hasMore, showMore };
}
