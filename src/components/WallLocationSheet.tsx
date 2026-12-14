import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { cachedMapTile } from '../services/mapTiles';
import { currentMobilePlace, searchMobilePlaces } from '../services/mobileLocations';
import { api } from '../services/api';
import { colors } from '../theme';
import { popularWallPlaces, wallMapTiles, wallPlaceForValue, worldwide } from '../utils/wallLocations';
import type { WallPlace } from '../utils/wallLocations';

function MapPreview({ place }: { place: WallPlace }) {
  const [width, setWidth] = useState(0);
  const [images, setImages] = useState<{ uri: string; left: number; top: number }[]>([]);
  const [failed, setFailed] = useState(false), [loading, setLoading] = useState(false), [retry, setRetry] = useState(0);
  const world = place.kind === 'world';
  useEffect(() => {
    let alive = true; setImages([]); setFailed(false);
    const tiles = wallMapTiles(place, width);
    setLoading(tiles.length > 0);
    if (tiles.length) Promise.all(tiles.map(async tile => ({ ...tile, uri: await cachedMapTile(tile.uri) }))).then(result => { if (alive) setImages(result); }).catch(() => { if (alive) setFailed(true); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [place.latitude, place.longitude, place.kind, width, world, retry]);
  return <View accessibilityLabel={`Map preview: ${place.name}`} onLayout={event => setWidth(event.nativeEvent.layout.width)} style={s.map}>
    {!failed ? images.map(tile => <Image accessibilityIgnoresInvertColors key={tile.uri} source={{ uri: tile.uri }} onError={() => setFailed(true)} style={[s.tile, { left: tile.left, top: tile.top }]} />) : null}
    {failed || !images.length ? <View style={s.mapFallback}>{loading ? <ActivityIndicator color={colors.blue} /> : <Ionicons name={world ? 'globe-outline' : 'map-outline'} color={colors.blue} size={world ? 60 : 32} />}<Text style={s.hint}>{loading ? 'Loading map...' : failed ? 'Map unavailable. You can still choose a location.' : 'Select a place to preview the map'}</Text>{failed ? <Pressable accessibilityRole="button" onPress={() => setRetry(value => value + 1)}><Text style={s.retry}>Retry map</Text></Pressable> : null}</View> : <View pointerEvents="none" style={s.mapMarker}><Text numberOfLines={1} style={s.mapLabel}>{place.name}</Text><View style={s.pulse}><View style={s.pin} /></View></View>}
    {images.length > 0 && !failed ? <Pressable accessibilityRole="link" accessibilityLabel="OpenStreetMap contributors" onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')} style={s.credit}><Text style={s.creditText}>? OpenStreetMap contributors</Text></Pressable> : null}
  </View>;
}

export function GlobalLocationSheet({ visible, value, onClose, onSelect, allowWorldwide = true, allowManualAddress = false }: { allowWorldwide?: boolean; allowManualAddress?: boolean; visible: boolean; value: string; onClose: () => void; onSelect: (place: WallPlace) => void }) {
  const [selected, setSelected] = useState<WallPlace>(worldwide);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<WallPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [current, setCurrent] = useState<WallPlace | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const revision = useRef(0), selectionRevision = useRef(0);
  useEffect(() => {
    const selection = ++selectionRevision.current;
    if (!visible) return;
    const initial = wallPlaceForValue(value); setSelected(initial); setQuery(''); setError(''); setCurrent(null);
    // Saved profile/Wall values contain labels, not coordinates. Recover the same
    // place without replacing the user's saved label or a newer draft selection.
    let alive = true;
    if (value && !Number.isFinite(initial.latitude)) {
      searchMobilePlaces(value).then(items => {
        const match = items.find(item => item.label.toLowerCase() === value.toLowerCase() || item.name.toLowerCase() === value.toLowerCase());
        if (alive && selectionRevision.current === selection && match) setSelected({ ...match, label: value });
      }).catch(() => {});
    }
    return () => { alive = false; };
  }, [visible, value]);
  useEffect(() => {
    const request = ++revision.current;
    setLocating(false); setError(''); setResults([]); setLoading(false);
    if (!visible || query.trim().length < 2) return () => { revision.current++; };
    setLoading(true);
    const timer = setTimeout(() => {
      searchMobilePlaces(query.trim()).then(items => { if (request === revision.current) setResults(items); }).catch(reason => { if (request === revision.current) setError(reason instanceof Error ? reason.message : 'Could not search locations.'); }).finally(() => { if (request === revision.current) setLoading(false); });
    }, 300);
    return () => { clearTimeout(timer); revision.current++; };
  }, [visible, query, retry]);
  const chooseCurrent = async () => {
    selectionRevision.current++;
    const request = ++revision.current;
    setLocating(true); setLoading(false); setError('');
    try {
      const place = await currentMobilePlace();
      if (request !== revision.current) return;
      setSelected(place); setCurrent(place);
    } catch (reason) { if (request === revision.current) setError(reason instanceof Error ? reason.message : 'Could not find your location.'); }
    finally { if (request === revision.current) setLocating(false); }
  };

  const choose = (place: WallPlace) => { selectionRevision.current++; revision.current++; setLocating(false); setLoading(false); setError(''); setSelected(place); };
  const row = (place: WallPlace, icon: keyof typeof Ionicons.glyphMap = 'location-outline') => <Pressable accessibilityRole="button" accessibilityState={{ selected: selected.label === place.label }} key={place.id || place.label} onPress={() => choose(place)} style={s.row}><View style={s.icon}><Ionicons name={icon} color={colors.blue} size={17} /></View><View style={s.rowBody}><Text style={s.rowTitle}>{place.name}</Text><Text style={s.hint}>{place.subtitle}</Text></View>{selected.label === place.label ? <Ionicons name="checkmark" color={colors.blue} size={23} /> : null}</Pressable>;
  return <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}><SafeAreaProvider><View style={s.overlay}>
    <Pressable accessibilityRole="button" accessibilityLabel="Close area picker" onPress={onClose} style={StyleSheet.absoluteFill} />
    <SafeAreaView edges={['top', 'left', 'right']} style={s.safe}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.keyboard}>
      <SafeAreaView edges={['bottom']} style={s.sheet}>
        <View style={s.handle} /><View style={s.header}><Text style={s.title}>{allowWorldwide ? 'Location' : 'Business location'}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close location picker" onPress={onClose} style={s.close}><Ionicons name="close" size={19} color={colors.muted} /></Pressable></View>
        {visible && (allowWorldwide || selected.label) ? <MapPreview place={selected} /> : <View style={[s.map, { justifyContent: 'center', alignItems: 'center' }]}><Ionicons name="location-outline" size={32} color={colors.faint} /><Text style={s.hint}>Choose your business location</Text></View>}
        <View style={s.search}><Ionicons name="search-outline" size={18} color={colors.faint} /><TextInput accessibilityLabel="Search a city, district or place" placeholder="Search a city, district or place" placeholderTextColor={colors.faint} value={query} onChangeText={setQuery} maxLength={120} style={s.input} autoCorrect={false} />{query ? <Pressable accessibilityLabel="Clear location search" hitSlop={8} onPress={() => setQuery('')}><Ionicons name="close-circle" color={colors.faint} size={18} /></Pressable> : null}</View>
        <ScrollView keyboardShouldPersistTaps="handled" style={s.list}>
          {!query.trim() ? <>{allowWorldwide ? row(worldwide, 'globe-outline') : null}<Pressable accessibilityRole="button" disabled={locating} onPress={chooseCurrent} style={s.row}><View style={s.icon}><Ionicons name="navigate" size={16} color={colors.muted} /></View><View style={s.rowBody}><Text style={s.rowTitle}>{'Current location'}</Text><Text style={s.hint}>{locating ? 'Finding your area…' : current ? current.label : 'Use your device location'}</Text></View>{locating ? <ActivityIndicator color={colors.blue} /> : null}</Pressable><Text style={s.popular}>POPULAR</Text></> : null}
          {loading ? <ActivityIndicator color={colors.blue} style={s.status} /> : null}
          {error ? <View style={s.status}><Text style={s.hint}>{error}</Text><Pressable onPress={() => query.trim().length >= 2 ? setRetry(count => count + 1) : chooseCurrent()}><Text style={s.retry}>Retry</Text></Pressable></View> : null}
          {!loading ? (query.trim().length >= 2 ? error ? [] : results : !query.trim() ? popularWallPlaces : []).map(place => row(place)) : null}
          {allowManualAddress && query.trim().length >= 3 && !loading && (error || !results.length) ? <Pressable accessibilityRole="button" accessibilityLabel="Use this address" onPress={() => choose({ name: query.trim(), label: query.trim(), kind: 'address' })} style={s.row}><View style={s.icon}><Ionicons name="location-outline" color={colors.blue} size={17} /></View><View style={s.rowBody}><Text style={s.rowTitle}>Use this address</Text><Text style={s.hint}>{query.trim()}</Text><Text style={s.hint}>Entered manually; opens in Google Maps</Text></View></Pressable> : null}
          {!loading && !error && query.trim().length >= 2 && !results.length ? <Text style={[s.hint, s.status]}>No places found. Try another city or district.</Text> : query.trim().length === 1 ? <Text style={[s.hint, s.status]}>Type at least two characters to search.</Text> : null}
        </ScrollView>
        <Pressable accessibilityRole="button" disabled={!allowWorldwide && !selected.label.trim()} onPress={() => { if (!allowWorldwide && !selected.label.trim()) return; onSelect(selected); onClose(); }} style={[s.done, !allowWorldwide && !selected.label.trim() && { opacity: .4 }]}><Text numberOfLines={1} style={s.doneText}>{!allowWorldwide && !selected.label.trim() ? 'Choose a location' : `Done \u00b7 ${selected.name}`}</Text></Pressable>
        {value ? <Pressable accessibilityRole="button" accessibilityLabel="Remove location" onPress={() => { onSelect(worldwide); onClose(); }} style={{ alignSelf: 'center', padding: 10 }}><Text style={s.hint}>Remove location</Text></Pressable> : null}
      </SafeAreaView>
    </KeyboardAvoidingView></SafeAreaView>
  </View></SafeAreaProvider></Modal>;
}
export const WallLocationSheet = GlobalLocationSheet;
const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,.65)', justifyContent: 'flex-end' }, safe: { maxHeight: '88%' }, keyboard: { flexShrink: 1 }, sheet: { flexShrink: 1, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingHorizontal: 20, backgroundColor: '#0D1014', paddingBottom: 16 },
  handle: { width: 32, height: 4, borderRadius: 3, backgroundColor: 'rgba(255,255,255,.28)', alignSelf: 'center', marginTop: 12, marginBottom: 12 }, header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }, title: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -.4 }, close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  map: { height: 168, borderRadius: 18, overflow: 'hidden', backgroundColor: '#17212A' }, tile: { position: 'absolute', width: 256, height: 256, opacity: .65 }, mapFallback: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, gap: 8 }, mapMarker: { position: 'absolute', top: '50%', left: '50%', alignItems: 'center', width: 0, height: 0 }, mapLabel: { position: 'absolute', bottom: 24, minWidth: 90, maxWidth: 270, textAlign: 'center', color: colors.text, backgroundColor: '#0D1014', borderWidth: 1, borderColor: colors.line, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, fontSize: 12, fontWeight: '700' }, pulse: { position: 'absolute', top: -14, left: -14, width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.blue, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17212A' }, pin: { width: 17, height: 17, borderRadius: 9, backgroundColor: colors.blue }, credit: { position: 'absolute', bottom: 3, right: 5, padding: 3, backgroundColor: '#0D1014' }, creditText: { color: colors.muted, fontSize: 8 },
  search: { height: 44, borderRadius: 14, backgroundColor: '#1B1E22', flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, marginTop: 12 }, input: { flex: 1, color: colors.text, fontSize: 13, paddingVertical: 8 }, list: { flexShrink: 1, minHeight: 72, marginTop: 4 }, row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 16, borderBottomWidth: 1, borderBottomColor: colors.line, paddingVertical: 11 }, icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#1B1E22', alignItems: 'center', justifyContent: 'center' }, rowBody: { flex: 1, gap: 5 }, rowTitle: { color: colors.text, fontWeight: '700', fontSize: 14 }, hint: { color: colors.faint, fontSize: 12, lineHeight: 17 }, popular: { color: colors.faint, fontSize: 11, fontWeight: '700', letterSpacing: 1, marginTop: 16, marginBottom: 3 }, status: { padding: 16 }, retry: { color: colors.blue, paddingVertical: 12 }, done: { minHeight: 46, borderRadius: 14, backgroundColor: colors.blue, alignItems: 'center', justifyContent: 'center', marginTop: 12, marginBottom: 12, paddingHorizontal: 14 }, doneText: { color: '#000', fontSize: 14, fontWeight: '700' },
});
