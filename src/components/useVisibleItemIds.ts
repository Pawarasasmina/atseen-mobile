import { useEffect, useRef, useState } from 'react';

/** Stable FlatList callbacks; scrolling updates state only when visible items change. */
export function useVisibleItemIds<T>(identity: string, keyFor: (item: T) => string) {
  const [visibleIds, setVisibleIds] = useState<string[]>([]);
  const key = useRef(keyFor); key.current = keyFor;
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 10 }).current;
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: T; isViewable?: boolean }[] }) => {
    const next = viewableItems.filter(row => row.isViewable !== false).map(row => key.current(row.item)).filter(Boolean);
    setVisibleIds(old => old.length === next.length && old.every((id, index) => id === next[index]) ? old : next);
  }).current;
  useEffect(() => { setVisibleIds(old => old.length ? [] : old); }, [identity]);
  return { visibleIds, viewabilityConfig, onViewableItemsChanged };
}
