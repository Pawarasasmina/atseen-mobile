import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { AppState, StyleSheet, Text, View, useWindowDimensions, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useScreenActive } from './RetainedTabs';
import { firstTimeHints, hintOrder, readFirstHints, rememberFirstHint, type FirstHintId } from '../utils/firstTimeHints';

type Rect = { x: number; y: number; width: number; height: number };
type Anchor = { key: string; id: FirstHintId; measure: () => Promise<Rect | null> };
type Tip = Anchor & { rect: Rect };
type HintContext = { active: Tip | null; register: (anchor: Anchor) => () => void; changed: () => void; dismiss: () => void; block: () => () => void };
const Context = createContext<HintContext | null>(null);

export function FirstTimeHintsProvider({ userId, route, enabled = true, children }: { userId: string; route: string; enabled?: boolean; children: ReactNode }) {
  const anchors = useRef(new Map<string, Anchor>()), seen = useRef(new Set<FirstHintId>()), finished = useRef(false);
  const [revision, setRevision] = useState(0), [ready, setReady] = useState(false), [active, setActive] = useState<Tip | null>(null), [blocks, setBlocks] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const { width, height } = useWindowDimensions(), insets = useSafeAreaInsets();
  const changed = useCallback(() => setRevision(value => value + 1), []);
  const dismiss = useCallback(() => setActive(null), []);
  const register = useCallback((anchor: Anchor) => { anchors.current.set(anchor.key, anchor); changed(); return () => { anchors.current.delete(anchor.key); changed(); }; }, [changed]);
  const block = useCallback(() => { setBlocks(value => value + 1); setActive(null); return () => setBlocks(value => Math.max(0, value - 1)); }, []);
  useEffect(() => { let alive = true; setReady(false); void readFirstHints(userId).then(value => { if (alive) { seen.current = value; setReady(true); } }); return () => { alive = false; }; }, [userId]);
  useEffect(() => { finished.current = false; setActive(null); changed(); }, [route, userId, changed]);
  useEffect(() => { const sub = AppState.addEventListener('change', state => { setForeground(state === 'active'); if (state !== 'active') setActive(null); }); return () => sub.remove(); }, []);
  useEffect(() => {
    if (!ready || !enabled || !foreground || blocks || finished.current) { if (!enabled || !foreground || blocks) setActive(null); return; }
    let alive = true;
    const timer = setTimeout(async () => {
      const candidates = [...anchors.current.values()].sort((a, b) => hintOrder.indexOf(a.id) - hintOrder.indexOf(b.id));
      for (const anchor of candidates) {
        if (seen.current.has(anchor.id)) continue;
        const rect = await anchor.measure();
        if (!alive) return;
        if (!anchors.current.has(anchor.key) || !rect || rect.width <= 0 || rect.height <= 0 || rect.x < 0 || rect.x + rect.width > width + 1 || rect.y < insets.top + 4 || rect.y + rect.height > height - insets.bottom - 70) continue;
        seen.current.add(anchor.id); finished.current = true; setActive({ ...anchor, rect }); void rememberFirstHint(userId, anchor.id); break;
      }
    }, 1100);
    return () => { alive = false; clearTimeout(timer); };
  }, [ready, enabled, foreground, blocks, revision, route, userId, width, height, insets.top, insets.bottom]);
  useEffect(() => { if (!active) return; const timer = setTimeout(dismiss, 4500); return () => clearTimeout(timer); }, [active, dismiss]);
  const value = useMemo(() => ({ active, register, changed, dismiss, block }), [active, register, changed, dismiss, block]);
  return <Context.Provider value={value}><View style={s.root} onTouchStart={dismiss} onTouchMove={dismiss}>{children}</View></Context.Provider>;
}

export function useFirstTimeHintsBlocked(blocked: boolean) {
  const block = useContext(Context)?.block;
  const activeScreen = useScreenActive();
  useEffect(() => { if (blocked && block && activeScreen) return block(); }, [blocked, block, activeScreen]);
}

export function HintAnchor({ id, enabled = true, children, style, onLayout, ...props }: ViewProps & { id: FirstHintId; enabled?: boolean; children: ReactNode }) {
  const context = useContext(Context), activeScreen = useScreenActive(), key = useId();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const { width } = useWindowDimensions(), insets = useSafeAreaInsets();
  const [bubbleHeight, setBubbleHeight] = useState(40);
  const measure = useCallback(() => new Promise<Rect | null>(resolve => {
    if (!ref.current) { resolve(null); return; }
    const timeout = setTimeout(() => resolve(null), 300);
    ref.current.measureInWindow((x, y, w, h) => { clearTimeout(timeout); resolve({ x, y, width: w, height: h }); });
  }), []);
  const register = context?.register;
  useEffect(() => { if (register && enabled && activeScreen) return register({ key, id, measure }); }, [register, enabled, activeScreen, key, id, measure]);
  const tip = context?.active?.key === key ? context.active : null;
  const bubbleWidth = Math.min(320, width - 32);
  const left = tip ? Math.max(16, Math.min(width - 16 - bubbleWidth, tip.rect.x + tip.rect.width / 2 - bubbleWidth / 2)) - tip.rect.x : 0;
  const below = tip ? tip.rect.y < insets.top + 140 : false;
  return <View {...props} ref={ref} collapsable={false} style={[style, tip && s.front]} onLayout={event => { onLayout?.(event); context?.changed(); }}>{children}
    {tip ? <View pointerEvents="none" accessibilityLiveRegion="polite" style={[s.bubble, { width: bubbleWidth, left, top: below ? tip.rect.height + 8 : -bubbleHeight - 8 }]} onLayout={event => setBubbleHeight(event.nativeEvent.layout.height)}><Text style={s.text}>{firstTimeHints[id]}</Text></View> : null}
  </View>;
}
const s = StyleSheet.create({ root: { flex: 1 }, front: { zIndex: 100, elevation: 20 }, bubble: { position: 'absolute', zIndex: 100, elevation: 20, backgroundColor: '#262C38', borderColor: '#FFFFFF15', borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 }, text: { color: '#F2F4F7', fontSize: 12.5, fontWeight: '600', lineHeight: 17, textAlign: 'center' } });
