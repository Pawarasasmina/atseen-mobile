import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

// Mirrors the web SupportPage help sections. Financial guidance follows the
// existing withdrawal flow; creator-income conversion is disabled by the API.
const sections = [
  { heading: 'Getting started', articles: [
    { title: 'What is @seen?', copy: '@seen is a place to show what you see — and get paid for it. A Seen is a short post of a real experience: a morning ritual, a trip, a routine, told in chapters.' },
    { title: 'Seen · Story · World', copy: 'A Seen lives in the Seen feed and can be free or paid. Paid Seens offer free preview chapters; fans pay once to unlock the rest. A Story lives on your avatar for 24 hours. Fans subscribe monthly to access your World.' },
    { title: 'Discover', copy: 'Discover shows people worth seeing next — friends first, then people picked for real reasons. We always tell you why. You can reset what Discover learned in Settings → Content preferences.' },
  ] },
  { heading: 'Coins & money', articles: [
    { title: 'How money works', copy: 'Fans buy coins and spend them on gifts, paid Seens, Worlds, support and Direct Access. Creator earnings use a fixed coin-to-dollar conversion rate. Wallet shows your earnings in dollars and the amount available to withdraw. Purchased coins cannot be converted back to cash. Payouts go to your approved bank after the clearing period.' },
    { title: 'Bonus coins', copy: 'Bigger packs include bonus coins. They sit in a separate balance, are spent first and can never be withdrawn.' },
    { title: 'Payouts', copy: 'Your earnings live in Wallet in dollars. Withdraw cleared earnings to your approved bank when you reach the minimum shown in Wallet. Bank transfers follow once your request is processed.' },
  ] },
  { heading: 'Your World', articles: [
    { title: '', copy: 'One creator — one world. A monthly subscription opens everything inside: chapters, private stories, closeness. Buying a single month works too — it simply opens the world for that month.' },
  ] },
  { heading: 'Safety', articles: [
    { title: '', copy: 'Block, report, mute and unsend live behind ••• on every post, profile and message. Views are always silent. Saves are anonymous. You choose who can message you in Settings. Muted and blocked lists are yours to manage anytime.' },
  ] },
  { heading: 'Account', articles: [
    { title: '', copy: '@seen speaks eight languages: English, العربية, Русский, Español, Français, Português, Українська, Deutsch. Creator verification is free. Deleting your account removes your content. Coins are non-refundable.' },
  ] },
];

const termsSections = [
  { heading: 'Terms of service', articles: [
    { title: 'The deal', copy: '@seen (Atseen) lets you publish what you see and earn from people who value it. You own your content. By posting you give @seen a licence to show it inside the app — nothing more.' },
    { title: 'Content rules', copy: '@seen is a safe-for-work platform. No nudity, no violence, no harassment, no stolen content. Real experiences, real you. Repeat violations end the account.' },
    { title: 'Coins & subscriptions', copy: 'Coins are a virtual item, not money: non-refundable, non-transferable, never convertible back to currency. World subscriptions renew monthly and cancel anytime — access stays until the paid month ends. Creator payouts: from $20, 3–5 business days.' },
    { title: 'Age', copy: '@seen is for people 18 and older.' },
  ] },
  { heading: 'Privacy', articles: [
    { title: 'What we collect', copy: 'Your profile, your content, and how you use the app — to make Discover honest and payments work. That’s it.' },
    { title: 'What we never do', copy: 'We don’t sell your data. Views are silent and never shown to others. Saves are anonymous. Your messages are yours — we read them only on your report.' },
    { title: 'Your controls', copy: 'Who can message you, muted, blocked, public supporters on/off, delete account — all in Settings, all instant.' },
    { title: 'Where we stand', copy: 'Atseen operates under European Union law. GDPR applies to everyone, everywhere — one standard, the strictest one.' },
  ] },
];

export function TermsPrivacyScreen({ onClose }: { onClose: () => void }) {
  return <HelpCenterScreen section="terms" onClose={onClose} />;
}

const aboutSections = [
  { heading: 'What we believe', articles: [{ title: '', copy: 'Social media made everyone watch a few. We think it should pay the many. Every person sees something worth showing — a morning, a city, a craft, a recovery, a first try. @seen turns being seen into income: not for influencers, for people.' }] },
  { heading: 'How it works', articles: [{ title: '', copy: 'You post Seens — short chaptered pieces of real life. Free, always. When people want more of your world, they subscribe to it: one world per creator, one honest monthly price. Fans spend coins; creators earn dollars, instantly and automatically. @seen takes a share and never charges creators a fee to exist.' }] },
  { heading: 'How we build', articles: [{ title: '', copy: 'Small team, big taste. Thin lines, quiet toasts, no dark patterns, no paywalled analytics, notifications that respect you, views that stay silent. Six languages from day one: English, العربية, Русский, Español, Français, Português. Built in Europe, GDPR-level privacy for everyone.' }] },
];

export function AboutScreen({ onClose }: { onClose: () => void }) {
  return <HelpCenterScreen section="about" onClose={onClose} />;
}

export function HelpCenterScreen({ onClose, section = 'help' }: { onClose: () => void; section?: 'help' | 'terms' | 'about' }) {
  const title = section === 'about' ? 'About' : section === 'terms' ? 'Terms & Privacy' : 'Help Center';
  const content = section === 'about' ? aboutSections : section === 'terms' ? termsSections : sections;
  const [error, setError] = useState('');
  const contact = async () => {
    setError('');
    try { await Linking.openURL('mailto:hello@atseen.com'); }
    catch { setError('Could not open your email app. You can email hello@atseen.com.'); }
  };
  return <Modal animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
    <SafeAreaView style={s.safe}>
      <ScrollView showsVerticalScrollIndicator contentContainerStyle={s.body}>
        <View style={s.header}><Pressable accessibilityRole="button" accessibilityLabel="Back to Settings" onPress={onClose} style={({ pressed }) => [s.back, pressed && { opacity: .65 }]}><Feather name="chevron-left" size={22} color="#FFF" /></Pressable><Text accessibilityRole="header" style={s.title}>{title}</Text></View>
        {section === 'about' ? <View style={{ marginTop: 18 }}><Text accessibilityLabel="@seen" style={{ color: '#FFF', fontSize: 26, fontWeight: '800', letterSpacing: -.5 }}><Text style={{ color: '#9CCBFF' }}>@</Text>seen</Text><Text style={{ color: 'rgba(255,255,255,.62)', fontSize: 14, marginTop: 4 }}>Be seen. Get paid.</Text></View> : null}
        {content.map(section => <View key={section.heading} style={s.section}>
          <Text accessibilityRole="header" style={s.heading}>{section.heading.toUpperCase()}</Text>
          {section.articles.map((article, index) => <View key={article.title || index}>
            {article.title ? <Text accessibilityRole="header" style={s.articleTitle}>{article.title}</Text> : null}
            <Text selectable style={s.copy}>{article.copy}</Text>
          </View>)}
        </View>)}
        <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}><Pressable accessibilityRole="link" accessibilityLabel="Email hello@atseen.com" onPress={() => void contact()} style={s.contact}><Text style={s.link}>hello@atseen.com</Text></Pressable>{section === 'about' ? <Text selectable style={{ color: 'rgba(255,255,255,.62)', fontSize: 13 }}> · atseen.com</Text> : null}</View>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0C0F' }, body: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 70 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 10 },
  back: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,.07)', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#FFF', fontSize: 18, fontWeight: '700', letterSpacing: -.3 },
  section: { marginTop: 24 }, heading: { color: 'rgba(255,255,255,.4)', fontSize: 11, fontWeight: '600', letterSpacing: 1.6 },
  articleTitle: { color: '#FFF', fontSize: 14.5, fontWeight: '700', marginTop: 16 },
  copy: { color: 'rgba(255,255,255,.62)', fontSize: 13, lineHeight: 22.1, marginTop: 9 },
  contact: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 3 },
  link: { color: '#9CCBFF', fontSize: 13, fontWeight: '700', lineHeight: 22.1 }, error: { color: '#FF969D', fontSize: 13, lineHeight: 20, marginTop: 10 },
});
