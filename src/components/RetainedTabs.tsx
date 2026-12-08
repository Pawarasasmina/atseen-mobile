import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Keyboard, StyleSheet, View } from 'react-native';
import type { MainTab } from '../types';

const ScreenActive = createContext({ visible: true, active: true });
export const useScreenActive = () => useContext(ScreenActive).active;
export const useScreenVisible = () => useContext(ScreenActive).visible;
const tabs: MainTab[] = ['seen', 'discover', 'wall', 'messages', 'profile'];

// The caller keys this host by account. Never share retained UI across logins.
export function RetainedTabs({ activeTab, covered = false, renderTab }: { activeTab: MainTab; covered?: boolean; renderTab: (tab: MainTab) => ReactNode }) {
  const [visited, setVisited] = useState<MainTab[]>([activeTab]);
  const [foreground, setForeground] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => { Keyboard.dismiss(); setVisited(current => current.includes(activeTab) ? current : [...current, activeTab]); }, [activeTab]);
  useEffect(() => { const listener = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => listener.remove(); }, []);
  return <View style={[s.container, covered && s.covered]}>{tabs.filter(tab => visited.includes(tab) || tab === activeTab).map(tab => {
    const visible = tab === activeTab && !covered;
    return <ScreenActive.Provider key={tab} value={{ visible, active: visible && foreground }}><View
      collapsable={false}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
      style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0, zIndex: visible ? 1 : 0 }]}
    >{renderTab(tab)}</View></ScreenActive.Provider>;
  })}</View>;
}
const s = StyleSheet.create({ container: { flex: 1, backgroundColor: '#0A0C0F' }, covered: { display: 'none' } });
