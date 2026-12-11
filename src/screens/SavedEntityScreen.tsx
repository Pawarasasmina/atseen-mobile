import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Image, Pressable, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNativeNavigation } from '../components/NativeNavigation';
import { api, resolveMediaUrl } from '../services/api';
import type { SavedEntry } from '../services/nativeFeatureTypes';
import { colors } from '../theme';

export function SavedEntityScreen({ id, type, onClose }: { id: string; type: 'place' | 'book' | 'journey'; onClose: () => void }) {
  const { openAppLink, nativeDestination } = useNativeNavigation();
  const [entity, setEntity] = useState<SavedEntry | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0), [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => { let alive = true; setEntity(null); setError(''); api.getSavedEntity(type, id).then(result => { if (alive) setEntity(result.entity); }).catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : 'This item is unavailable.'); }); return () => { alive = false; }; }, [type, id, retry]);
  const toggleSave = async () => {
    if (!entity || lock.current) return; lock.current = true; setBusy(true); setError('');
    const category = type === 'place' ? 'places' : type === 'book' ? 'books' : 'journeys';
    try { if (entity.saved) await api.removeSavedItem(category, id); else await api.saveSavedItem(category, id); setEntity(current => current ? { ...current, saved: !current.saved } : current); DeviceEventEmitter.emit('profile:refresh'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update Saved.'); }
    finally { lock.current = false; setBusy(false); }
  };
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}><Pressable accessibilityRole="button" onPress={onClose} style={{ padding: 20 }}><Text style={{ color: colors.blue }}>Back</Text></Pressable><ScrollView contentContainerStyle={{ padding: 22, gap: 20 }}>
    {!entity && !error ? <ActivityIndicator color={colors.blue} /> : null}
    {entity ? <>{entity.image ? <Image source={{ uri: resolveMediaUrl(entity.image) }} style={{ height: 240, width: '100%', borderRadius: 20 }} /> : null}<Text style={{ color: colors.text, fontSize: 27, fontWeight: '800' }}>{entity.title}</Text><Text style={{ color: colors.muted }}>{entity.subtitle || entity.category}</Text><Text style={{ color: colors.text, lineHeight: 25 }}>{entity.description}</Text>{entity.address ? <Text style={{ color: colors.muted }}>{entity.address}</Text> : null}{entity.creator?.username ? <Pressable accessibilityRole="button" onPress={() => void openAppLink(`/profile/${encodeURIComponent(entity.creator!.username!)}`)}><Text style={{ color: colors.blue }}>By @{entity.creator.username}</Text></Pressable> : null}<Pressable accessibilityRole="button" disabled={busy} onPress={() => void toggleSave()} style={{ padding: 17, borderRadius: 20, backgroundColor: colors.surface }}>{busy ? <ActivityIndicator color={colors.blue} /> : <Text style={{ color: colors.blue }}>{entity.saved ? 'Remove from Saved' : 'Save'}</Text>}</Pressable></> : null}
    {error ? <Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text> : null}{error && !entity ? <Pressable onPress={() => setRetry(value => value + 1)}><Text style={{ color: colors.blue }}>Retry</Text></Pressable> : null}
  </ScrollView>{nativeDestination}</SafeAreaView>;
}
