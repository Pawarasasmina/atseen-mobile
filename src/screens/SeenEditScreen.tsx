import { useEffect, useState } from 'react';
import { ActivityIndicator, DeviceEventEmitter, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SeenComposer } from '../components/SeenComposer';
import { api } from '../services/api';
import { editVersion, type EditableSeen } from '../services/seenEditing';
import type { Session } from '../types';
import { colors } from '../theme';

export function SeenEditScreen({ id, session, onClose, focusCover = false, closeRequest }: { closeRequest?: { current: (() => void) | null }; id: string; session: Session; onClose: () => void; focusCover?: boolean }) {
  const [publication, setPublication] = useState<EditableSeen | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => {
    let alive = true; setPublication(null); setError('');
    void (async () => {
      let item = (await api.getMyPublication(id, session.accessToken)).publication as EditableSeen;
      if (item.kind !== 'SEEN') throw new Error('This is not an editable Seen.');
      // Opening the editor is read-only. The revision starts on the first Save/Publish.
      if (!['DRAFT', 'CHANGES_REQUESTED', 'PUBLISHED', 'PENDING_REVIEW'].includes(item.status || '')) throw new Error('This Seen is unavailable for editing.');
      editVersion(item.statusVersion);
      if (alive) setPublication(item);
    })().catch(cause => { if (alive) setError(cause instanceof Error ? cause.message : 'Could not load this Seen.'); });
    return () => { alive = false; };
  }, [id, session.accessToken, retry]);
  if (publication) return <SeenComposer closeRequest={closeRequest} key={id} accessToken={session.accessToken} pricingMode={publication.pricing?.mode === 'ONE_TIME' ? 'ONE_TIME' : 'FREE'} initialPublication={publication} focusCover={focusCover} onBack={onClose} onPublished={() => { DeviceEventEmitter.emit('profile:refresh'); onClose(); }} />;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg, padding: 20 }}><Pressable accessibilityRole="button" onPress={onClose}><Text style={{ color: colors.blue }}>Back</Text></Pressable>{error ? <View style={{ marginTop: 30 }}><Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text><Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={{ color: colors.blue, paddingVertical: 20 }}>Retry</Text></Pressable></View> : <ActivityIndicator color={colors.blue} />}</SafeAreaView>;
}
