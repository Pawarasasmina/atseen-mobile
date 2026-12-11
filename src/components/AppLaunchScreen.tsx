import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

/** Expo Go preview and the branded view shown while restoring the session. */
export function AppLaunchScreen({ onPreviewFinished }: { onPreviewFinished?: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || !onPreviewFinished) return;
    const timer = setTimeout(onPreviewFinished, 1000);
    return () => clearTimeout(timer);
  }, [ready, onPreviewFinished]);
  return <View style={styles.screen} accessibilityLabel="Atseen is starting">
    <StatusBar style="light" />
    <Image source={require('../../assets/splash-icon.png')} style={styles.logo}
      resizeMode="contain" accessibilityLabel="Atseen eye" onLoadEnd={() => setReady(true)} />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0C0F' },
  logo: { width: 200, height: 200 },
});
