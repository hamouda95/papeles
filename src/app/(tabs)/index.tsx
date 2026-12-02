import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AlertCta } from '@/components/alert-cta';
import { ALIASES, continentOf } from '@/lib/geo';
import { findNearby, type NearbyGroup } from '@/lib/nearby';
import { FilterPill, OptionSheet, type Option } from '@/components/filter-sheet';
import { PlaceSearch, type Place } from '@/components/place-search';
import { Appear, PressableScale, Skeleton } from '@/components/motion';
import { flagOf } from '@/components/trip-card';
import { TripRow } from '@/components/trip-row';
import { Button, Card, Empty, ErrorText } from '@/components/ui';
import { colors, gradient, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useNotifications } from '@/lib/notifications';
import { CITIES, COUNTRIES, MODES, otherSide, toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TravelMode, TripSearchRow } from '@/lib/types';
import { useGutter } from '@/lib/layout';

const WHEN: Option[] = [
  { key: '7', label: '7 prochains jours' },
  { key: '14', label: '14 prochains jours' },
  { key: '31', label: 'Dans le mois' },
  { key: '92', label: 'Dans les 3 mois' },
  { key: '183', label: 'Dans les 6 mois' },
];
const SORTS: Option[] = [
  { key: 'date', label: 'Départ le plus proche' },
  { key: 'note', label: 'Mieux notés' },
  { key: 'remises', label: 'Plus de remises réussies' },
];
type Sheet = 'when' | 'mode' | 'sort' | null;

// Lieux proposés dans les deux champs (Europe <-> Afrique, dans les deux sens)
const ALL_PLACES: Place[] = [
  ...COUNTRIES.map((c): Place => ({ kind: 'country', name: c, country: c })),
  ...CITIES.map((c): Place => ({ kind: 'city', name: c.name, country: c.country, aliases: ALIASES[c.name] })),
];

// « Depuis l'Europe, l'arrivée est en Afrique » quand on tape une ville du même côté
function sideHint(other: Place | null, field: 'départ' | 'arrivée') {
  const side = continentOf(other?.country);
  if (!side) return undefined;
  const here = side === 'EU' ? 'l’Europe' : 'l’Afrique';
  const there = side === 'EU' ? 'en Afrique' : 'en Europe';
  return field === 'arrivée'
    ? `Depuis ${here}, l'arrivée doit être ${there}. Touchez ⇅ pour inverser le sens.`
    : `Pour aller vers ${here}, le départ doit être ${there}. Touchez ⇅ pour inverser le sens.`;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
}

export default function Rechercher() {
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  const { profile } = useAuth();
  const { tripsVersion } = useNotifications();

  const [fromPlace, setFromPlace] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const from = fromPlace?.kind === 'city' ? fromPlace.name : null;
  const fromCountry = fromPlace?.kind === 'country' ? fromPlace.name : null;
  const to = dest?.kind === 'city' ? dest.name : null;
  const country = dest?.kind === 'country' ? dest.name : null;
  const [within, setWithin] = useState<string | null>(null);
  const [mode, setMode] = useState<TravelMode | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<string>('date');
  const [sheet, setSheet] = useState<Sheet>(null);

  const [trips, setTrips] = useState<TripSearchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nearby, setNearby] = useState<NearbyGroup[]>([]);
  const latest = useRef(0);

  const search = useCallback(async () => {
    const ticket = ++latest.current; // une réponse lente ne remplace pas une plus récente
    setError(null);
    setSearching(true);
    try {
      let query = supabase.from('trip_search').select('*').eq('is_mine', false).order('travel_date').limit(80);
      if (from) query = query.eq('from_city', from);
      else if (fromCountry) query = query.eq('from_country', fromCountry);
      if (to) query = query.eq('to_city', to);
      else if (country) query = query.eq('to_country', country);
      if (mode) query = query.eq('mode', mode);
      if (verifiedOnly) query = query.eq('traveler_verified', true);
      if (within) {
        const limit = new Date();
        limit.setDate(limit.getDate() + Number(within));
        query = query.lte('travel_date', toIsoDate(limit));
      }
      const { data, error } = await query;
      if (ticket !== latest.current) return;
      if (error) setError(error.message);
      else setTrips((data ?? []) as TripSearchRow[]);
      // Rien sur la route exacte : on cherche les trajets proches
      const near = !error && !data?.length && (fromPlace || dest) ? await findNearby(fromPlace, dest) : [];
      if (ticket === latest.current) setNearby(near);
    } catch (e) {
      if (ticket === latest.current) setError(e instanceof Error ? e.message : 'Recherche impossible');
    } finally {
      if (ticket === latest.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  }, [from, fromCountry, to, country, mode, verifiedOnly, within, fromPlace, dest]);

  // Relance à chaque retour sur l'onglet, à chaque filtre, et dès qu'un trajet change (en direct)
  useFocusEffect(
    useCallback(() => {
      search();
    }, [search, tripsVersion]),
  );
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  async function refresh() {
    setRefreshing(true);
    await search();
    setRefreshing(false);
  }

  const activeCount = [dest, fromPlace, within, mode].filter(Boolean).length + (verifiedOnly ? 1 : 0);
  function resetFilters() {
    setFromPlace(null);
    setDest(null);
    setWithin(null);
    setMode(null);
    setVerifiedOnly(false);
  }

  // Tri local (la base renvoie par date)
  const sorted = useMemo(() => {
    if (sort === 'note') return [...trips].sort((a, b) => (b.traveler_rating ?? 0) - (a.traveler_rating ?? 0) || (b.traveler_reviews ?? 0) - (a.traveler_reviews ?? 0));
    if (sort === 'remises') return [...trips].sort((a, b) => (b.traveler_deliveries ?? 0) - (a.traveler_deliveries ?? 0));
    return trips;
  }, [trips, sort]);

  // Trajet déjà demandé : on montre la demande au lieu de rouvrir le formulaire
  function openTrip(t: TripSearchRow) {
    if (t.my_request_status) router.push({ pathname: '/demandes', params: { tab: 'envoyee' } });
    else {
      // Trajet proche qui n'arrive pas dans la ville cherchée : on préremplit la ville finale
      const finalCity = dest?.kind === 'city' && dest.name !== t.to_city ? dest.name : undefined;
      router.push({ pathname: '/demander/[tripId]', params: { tripId: t.id, ...(finalCity ? { finalCity } : {}) } });
    }
  }
  const routeLabel = fromPlace && dest ? `${fromPlace.name} → ${dest.name}` : dest ? `la route vers ${dest.name}` : fromPlace ? `les départs de ${fromPlace.name}` : null;

  // Options des filtres
  const modeOptions: Option[] = MODES.map((m) => ({ key: m.value, label: `${m.emoji}  ${m.label}` }));

  const countLabel = useMemo(() => {
    if (loading) return ' ';
    if (trips.length === 0) {
      const n = nearby.reduce((k, g) => k + g.trips.length, 0);
      return n ? `${n} trajet${n > 1 ? 's' : ''} proche${n > 1 ? 's' : ''}` : 'Aucun voyageur';
    }
    return `${trips.length} voyageur${trips.length > 1 ? 's' : ''}`;
  }, [loading, trips.length, nearby]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: space.xxl * 2 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} tintColor={colors.primary} />}>
        {/* En-tête compact en dégradé */}
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + space.md, paddingHorizontal: gutter }]}>
          <Animated.Text entering={FadeInDown.duration(450)} style={styles.hello}>
            {greeting()}
            {profile?.first_name ? ` ${profile.first_name}` : ''} 👋
          </Animated.Text>
          <Animated.Text entering={FadeInDown.delay(80).duration(450)} style={styles.heroTitle}>
            Où va votre document ?
          </Animated.Text>
        </LinearGradient>

        {/* Recherche façon Google Flights : on tape, les villes sont suggérées */}
        <View style={[styles.filters, { paddingHorizontal: gutter }]}>
          <View style={styles.searchCard}>
            <View style={{ marginRight: 52, gap: space.sm }}>
            <PlaceSearch icon="depart" placeholder="D'où part le document ?" places={otherSide(ALL_PLACES, dest)} allPlaces={ALL_PLACES} excludedHint={sideHint(dest, 'départ')} value={fromPlace} onChange={setFromPlace} flagOf={flagOf} />
            <PlaceSearch icon="arrivee" placeholder="Vers où ? Ville ou pays" places={otherSide(ALL_PLACES, fromPlace)} allPlaces={ALL_PLACES} excludedHint={sideHint(fromPlace, 'arrivée')} value={dest} onChange={setDest} flagOf={flagOf} />
            </View>
            {/* Inverser le sens, comme sur Google Flights : à droite des deux champs */}
            <PressableScale
              onPress={() => {
                setFromPlace(dest);
                setDest(fromPlace);
              }}
              hapticKind="select"
              scaleTo={0.85}
              accessibilityRole="button"
              accessibilityLabel="Inverser départ et arrivée"
              style={styles.swap}>
              <Text style={styles.swapText}>⇅</Text>
            </PressableScale>
          </View>
          <View style={styles.pills}>
            <FilterPill label="Dates" value={within ? WHEN.find((w) => w.key === within)?.label : null} onPress={() => setSheet('when')} />
            <FilterPill label="Transport" value={mode ? MODES.find((m) => m.value === mode)?.label : null} onPress={() => setSheet('mode')} />
            <PressableScale
              onPress={() => setVerifiedOnly((v) => !v)}
              hapticKind="select"
              scaleTo={0.95}
              accessibilityRole="switch"
              accessibilityState={{ checked: verifiedOnly }}
              style={[styles.toggle, verifiedOnly && { backgroundColor: colors.success, borderColor: colors.success }]}>
              <Text style={[styles.toggleText, verifiedOnly && { color: '#fff' }]}>{verifiedOnly ? '✓ Vérifiés' : 'Vérifiés seulement'}</Text>
            </PressableScale>
          </View>
          <View style={styles.resultsHeader}>
            <Text style={styles.count}>
              {countLabel}
              {searching && !loading ? '  ·  …' : ''}
            </Text>
            {trips.length > 1 ? (
              <Text style={styles.sortLink} onPress={() => setSheet('sort')} accessibilityRole="button">
                Trier ▾
              </Text>
            ) : null}
            {activeCount > 0 ? (
              <Text style={styles.reset} onPress={resetFilters} accessibilityRole="button">
                Effacer ({activeCount})
              </Text>
            ) : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: gutter, gap: space.md }}>
          <ErrorText message={error} />
          {loading ? (
            <Card style={{ padding: 0, gap: 0 }}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.skeletonRow, i < 3 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                  <Skeleton height={56} width={54} style={{ borderRadius: radius.md }} />
                  <View style={{ flex: 1, gap: 8 }}>
                    <Skeleton height={16} width="70%" />
                    <Skeleton height={12} width="45%" />
                  </View>
                </View>
              ))}
            </Card>
          ) : trips.length === 0 ? (
            <Animated.View entering={FadeIn} style={{ gap: space.md }}>
              <Empty
                title={routeLabel ? `Personne sur ${routeLabel} pour l'instant` : 'Aucun voyageur pour ces filtres'}
                hint={
                  nearby.length
                    ? 'Pas de voyageur sur votre route exacte. Voici les trajets les plus proches : regardez bien où se fait la remise et où arrive le voyageur.'
                    : within || mode || verifiedOnly
                      ? 'Retirez un filtre (dates, transport, vérifiés) pour voir plus de trajets.'
                      : 'Créez une alerte : on vous prévient dès qu’un voyageur publie ce trajet.'
                }
              />
              {nearby.map((g) => (
                <View key={g.reason} style={{ gap: space.xs }}>
                  <Text style={styles.nearbyTitle}>{g.reason}</Text>
                  <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                    {g.trips.map((t, i) => (
                      <TripRow key={t.id} trip={t} last={i === g.trips.length - 1} onPress={() => openTrip(t)} />
                    ))}
                  </Card>
                </View>
              ))}
              <AlertCta from={fromPlace} dest={dest} />
              {activeCount ? <Button title="Voir tous les trajets" variant="secondary" onPress={resetFilters} /> : null}
            </Animated.View>
          ) : (
            <Appear>
              <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                {sorted.map((t, i) => (
                  <TripRow key={t.id} trip={t} last={i === sorted.length - 1} onPress={() => openTrip(t)} />
                ))}
              </Card>
            </Appear>
          )}
          {!loading && trips.length > 0 && dest ? (
            <AlertCta from={fromPlace} dest={dest} compact />
          ) : null}
        </View>
      </ScrollView>

      <OptionSheet
        visible={sheet === 'when'}
        title="Quand part le voyageur ?"
        allLabel="Toutes les dates"
        options={WHEN}
        selected={within}
        onSelect={setWithin}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'sort'}
        title="Trier les voyageurs"
        allLabel="Départ le plus proche"
        options={SORTS.slice(1)}
        selected={sort === 'date' ? null : sort}
        onSelect={(k) => setSort(k ?? 'date')}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'mode'}
        title="Moyen de transport"
        allLabel="Tous"
        options={modeOptions}
        selected={mode}
        onSelect={(k) => setMode(k as TravelMode | null)}
        onClose={() => setSheet(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: space.lg, paddingBottom: space.xl + space.lg, gap: 2 },
  nearbyTitle: { fontSize: 13, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.3, marginTop: space.xs },
  sortLink: { color: colors.primary, fontWeight: '700', fontSize: 14, marginLeft: 'auto', marginRight: space.md, paddingVertical: space.sm },
  swap: {
    position: 'absolute',
    right: space.md,
    top: '50%',
    marginTop: -22,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
    elevation: 3,
    shadowColor: '#0B3B38',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  swapText: { fontSize: 20, fontWeight: '900', color: colors.primary, lineHeight: 22 },
  searchCard: {
    zIndex: 20,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.md,
    gap: space.sm,
    marginTop: -space.xl - space.lg,
    shadowColor: '#0B3B38',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  hello: { color: 'rgba(255,255,255,0.88)', fontSize: 15, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  filters: {
    zIndex: 10,
    backgroundColor: colors.background,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.sm,
    gap: space.sm,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  toggle: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  toggleText: { fontSize: 14, fontWeight: '700', color: colors.text },
  resultsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingTop: space.xs },
  count: { fontSize: 17, fontWeight: '800', color: colors.text },
  reset: { fontSize: 14, fontWeight: '700', color: colors.primary, paddingVertical: space.xs },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
});
