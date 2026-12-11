import { SeenEye } from './SeenEye';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../theme';

export const REPORT_REASONS = [
  { code: 'SPAM', label: 'Spam' },
  { code: 'FALSE_INFORMATION', label: 'False information' },
  { code: 'HARASSMENT', label: 'Harassment' },
  { code: 'HATE', label: 'Hate' },
  { code: 'NUDITY', label: 'Nudity' },
  { code: 'ILLEGAL_CONTENT', label: 'Illegal content' },
  { code: 'COPYRIGHT', label: 'Copyright' },
  { code: 'OTHER', label: 'Other' },
] as const;

export function UniversalReportSheet({ visible, title, onSubmit, onClose }: { visible: boolean; title: string; onSubmit: (reason: string) => Promise<unknown>; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false), [submitted, setSubmitted] = useState(false);
  useEffect(() => { if (!visible) { setSubmitting(false); setSubmitted(false); } }, [visible]);
  const report = async (reason: string) => {
    if (submitting) return;
    setSubmitting(true);
    try { await onSubmit(reason); setSubmitted(true); }
    catch (error) { Alert.alert('Could not submit report', error instanceof Error ? error.message : 'Please retry.'); }
    finally { setSubmitting(false); }
  };
  const close = () => { if (!submitting) onClose(); };
  return <Modal animationType="slide" presentationStyle="overFullScreen" statusBarTranslucent transparent visible={visible} onRequestClose={close}>
    <Pressable accessibilityLabel="Close report" disabled={submitting} onPress={close} style={s.overlay}>
      <Pressable accessibilityLabel={title} accessibilityRole="menu" onPress={() => undefined} style={[s.sheet, submitted && s.successSheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
        <View style={s.handle} />
        {submitted ? <View style={s.success}>
          <SeenEye color="rgba(156,203,255,.62)" size={38} />
          <Text style={s.successTitle}>Thank you</Text>
          <Text style={s.successCopy}>Our team will review this shortly.</Text>
          <Pressable accessibilityRole="button" onPress={close} style={s.done}><Text style={s.doneText}>Done</Text></Pressable>
        </View> : <>
          <Text style={s.title}>{title}</Text>
          <Text style={s.subtitle}>Why are you reporting this?</Text>
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} style={s.reasons}>
            {REPORT_REASONS.map(reason => <Pressable accessibilityRole="menuitem" disabled={submitting} key={reason.code} onPress={() => void report(reason.code)} style={s.row}>
              <Text style={s.reason}>{reason.label}</Text><Ionicons color={colors.faint} name="chevron-forward" size={17} />
            </Pressable>)}
          </ScrollView>
          {submitting ? <View style={s.loading}><ActivityIndicator color={colors.blue} /></View> : null}
        </>}
      </Pressable>
    </Pressable>
  </Modal>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(2,4,8,.68)' },
  sheet: { maxHeight: '62%', minHeight: 455, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: '#0D1117', paddingHorizontal: 20, paddingTop: 10 },
  successSheet: { minHeight: 235, maxHeight: 235 }, handle: { width: 34, height: 4, alignSelf: 'center', borderRadius: 3, backgroundColor: 'rgba(255,255,255,.32)', marginBottom: 20 },
  title: { color: colors.text, fontSize: 20, lineHeight: 26, fontWeight: '900' }, subtitle: { color: colors.blue, fontSize: 13, marginTop: 5, marginBottom: 10 }, reasons: { flexGrow: 0 },
  row: { height: 39, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.line }, reason: { flex: 1, color: colors.text, fontSize: 13, fontWeight: '800' }, loading: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(13,17,23,.65)', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  success: { flex: 1, alignItems: 'center', paddingHorizontal: 2 }, successTitle: { color: colors.text, fontSize: 18, fontWeight: '900', marginTop: 10 }, successCopy: { color: colors.muted, fontSize: 13, marginTop: 6 }, done: { width: '100%', height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: 'rgba(255,255,255,.08)', marginTop: 18 }, doneText: { color: colors.text, fontSize: 14, fontWeight: '900' },
});
