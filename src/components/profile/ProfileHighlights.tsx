import { HintAnchor } from '../FirstTimeHints';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { api } from '../../services/api';
import type { ProfilePhoto } from '../../types';
import type { ProfileHighlight } from '../../services/publicProfileTypes';
import { colors } from '../../theme';
import { ProfileImage } from './ProfilePrimitives';
import { ProfileSheet, SheetRow } from './ProfileSheets';
import { HighlightCreator, HighlightStoryCover } from './HighlightCreator';

export function ProfileHighlights({ ownerId, revision, onView }: { ownerId: string; revision: number; onView: (items: ProfilePhoto[]) => void }) {
  const [items, setItems] = useState<ProfileHighlight[]>([]);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState<ProfileHighlight | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const row = useRef<ComponentRef<typeof ScrollView>>(null), revealCreated = useRef(false);
  useEffect(() => {
    let alive = true;
    setError('');
    api.getPublicProfileHighlights(ownerId).then(result => { if (alive) setItems(result.items); }).catch(() => { if (alive) setError('Highlights could not load. Tap to retry.'); });
    return () => { alive = false; };
  }, [ownerId, revision, retry]);
  const save = async (remove = false) => {
    if (!editing || locked.current) return;
    locked.current = true; setBusy(true);
    try {
      if (remove) await api.deleteProfileHighlight(editing.id);
      else await api.renameProfileHighlight(editing.id, name.trim());
      setEditing(null); setRetry(value => value + 1);
    } catch (reason) { Alert.alert('Could not update highlight', reason instanceof Error ? reason.message : 'Please retry.'); }
    finally { locked.current = false; setBusy(false); }
  };
  return <><HintAnchor id="highlights" enabled={!creating && !editing}><ScrollView ref={row} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row} onContentSizeChange={() => { if (revealCreated.current) { revealCreated.current = false; row.current?.scrollToEnd({ animated: true }); } }}>
    {items.map(item => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`View ${item.name}; hold to manage`} onLongPress={() => { setName(item.name); setEditing(item); }} onPress={() => onView(item.stories.map(story => ({ ...story, mediaUrl: story.mediaUrl || story.image })))} style={s.item}><View style={s.cover}>{item.stories.length ? <HighlightStoryCover story={item.stories.find(story => (story.thumbnailUrl || story.mediaUrl || story.image) === item.coverUrl) || item.stories[0]} /> : <ProfileImage uri={item.coverUrl} style={StyleSheet.absoluteFill} />}</View><Text numberOfLines={1} style={s.label}>{item.name}</Text></Pressable>)}
    <Pressable accessibilityRole="button" accessibilityLabel="Create story highlight" onPress={() => setCreating(true)} style={s.item}><View style={[s.cover, s.add]}><Feather name="plus" size={23} color={colors.muted} /></View><Text style={s.label}>New</Text></Pressable>
  </ScrollView></HintAnchor>{error && !editing ? <Pressable onPress={() => setRetry(value => value + 1)}><Text style={s.error}>{error}</Text></Pressable> : null}
  {creating ? <HighlightCreator onClose={() => setCreating(false)} onCreated={highlight => { revealCreated.current = true; setItems(old => [...old.filter(item => item.id !== highlight.id), highlight]); setCreating(false); AccessibilityInfo.announceForAccessibility('Added to your profile'); setRetry(value => value + 1); }} /> : null}
  {editing ? <ProfileSheet title="Edit highlight" onClose={() => { if (!busy) setEditing(null); }}><TextInput accessibilityLabel="Highlight name" placeholder="Highlight name" placeholderTextColor={colors.faint} editable={!busy} maxLength={30} value={name} onChangeText={setName} style={s.input} />
    <SheetRow title={busy ? 'Saving…' : 'Save highlight'} disabled={busy || !name.trim()} onPress={() => void save()} />
    <SheetRow title="Delete highlight" disabled={busy} onPress={() => Alert.alert('Delete highlight?', 'The original stories stay in your archive.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => void save(true) }])} />
  </ProfileSheet> : null}</>;
}

const s = StyleSheet.create({ row: { gap: 15, paddingTop: 15, paddingBottom: 3 }, item: { width: 61, alignItems: 'center' }, cover: { width: 61, height: 61, borderRadius: 31, overflow: 'hidden', borderWidth: 2, borderColor: '#34383E' }, add: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0C1014' }, label: { color: colors.muted, fontSize: 10.5, marginTop: 8 }, error: { color: colors.danger, fontSize: 12, paddingVertical: 8 }, input: { color: colors.text, borderRadius: 12, backgroundColor: colors.surface2, padding: 12, marginBottom: 12 } });
