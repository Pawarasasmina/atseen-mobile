import { useState } from "react";
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../theme";
import { SeenComposer, type SeenPricingMode } from "./SeenComposer";

export function SeenCreateFlow({ accessToken, initialMode = null, onClose, onPublished }: { accessToken: string; initialMode?: SeenPricingMode | null; onClose: () => void; onPublished: () => void }) {
  const [mode, setMode] = useState<SeenPricingMode | null>(initialMode);
  return <Modal animationType={mode ? "slide" : "fade"} onRequestClose={mode ? () => setMode(null) : onClose} transparent={!mode} visible>
    {mode ? <SeenComposer accessToken={accessToken} pricingMode={mode} onBack={() => setMode(null)} onPublished={onPublished} /> : <View style={s.overlay}>
      <Pressable accessibilityLabel="Close Seen creation" onPress={onClose} style={StyleSheet.absoluteFill} />
      <SafeAreaView style={s.sheet}><View style={s.handle} /><Text style={s.title}>New Seen</Text><Text style={s.subtitle}>Pick the format first — they’re built differently.</Text>
        <Choice icon="eye-outline" title="Free Seen" lines={["Up to 5 short chapters", "Everyone reads every chapter"]} benefit="Grows your audience" onPress={() => setMode("FREE")} />
        <Choice icon="lock-closed-outline" title="Paid Seen" lines={["Up to 10 chapters — deeper, more detailed", "Chapter 1 is a free preview, the rest unlock once"]} benefit="You get $19 per unlock at 190 coins" onPress={() => setMode("ONE_TIME")} />
      </SafeAreaView>
    </View>}
  </Modal>;
}

function Choice({ benefit, icon, lines, onPress, title }: { benefit: string; icon: keyof typeof Ionicons.glyphMap; lines: string[]; onPress: () => void; title: string }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={s.card}><View style={s.icon}><Ionicons color={colors.blue} name={icon} size={20} /></View><View style={s.copy}><Text style={s.cardTitle}>{title}</Text>{lines.map((line) => <Text key={line} style={s.line}>{line}</Text>)}<Text style={s.benefit}>{benefit}</Text></View><Ionicons color={colors.faint} name="chevron-forward" size={14} /></Pressable>;
}

const s = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,3,7,.68)" },
  sheet: { paddingHorizontal: 20, paddingTop: 11, paddingBottom: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderWidth: 1, borderBottomWidth: 0, borderColor: colors.line, backgroundColor: "#0D1117" },
  handle: { width: 34, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,.32)", alignSelf: "center", marginBottom: 18 },
  title: { color: colors.text, fontSize: 21, fontWeight: "900", letterSpacing: -.4 }, subtitle: { color: colors.muted, fontSize: 12, marginTop: 4, marginBottom: 14 },
  card: { minHeight: 120, flexDirection: "row", alignItems: "flex-start", gap: 13, padding: 14, marginBottom: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.line, backgroundColor: "rgba(255,255,255,.025)" },
  icon: { width: 42, height: 42, borderRadius: 13, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(156,203,255,.11)" }, copy: { flex: 1 },
  cardTitle: { color: colors.text, fontSize: 15, fontWeight: "900", marginBottom: 4 }, line: { color: colors.muted, fontSize: 11.5, lineHeight: 17 }, benefit: { color: "#78D6A0", fontSize: 10.5, fontWeight: "800", marginTop: 9 },
});
