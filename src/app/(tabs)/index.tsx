import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FilterPill, OptionSheet, type Option } from '@/components/filter-sheet';
import { Appear, PressableScale, Skeleton } from '@/components/motion';
import { flagOf } from '@/components/trip-card';
import { TripRow } from '@/components/trip-row';
import { Button, Card, Empty, ErrorText } from '@/components/ui';
import { colors, gradient, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useNotifications } from '@/lib/notifications';
import { FRANCE, MAGHREB, MODES, toIsoDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TravelMode, TripSearchRow } from '@/lib/types';

const COUNTRIES = ['Algérie', 'Maroc', 'Tunisie'] as const;
const WHEN: Option[] = [
  { key: '7', label: '7 prochains jours' },
  { key: '14', label: '14 prochains jours' },
  { key: '31', label: '31 prochains jours' },
];
type Sheet = 'country' | 'from' | 'to' | 'when' | 'mode' | null;

function greeting() {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
}

export default function Rechercher() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { tripsVersion } = useNotifications();

  const [country, setCountry] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [within, setWithin] = useState<string | null>(null);
  const [mode, setMode] = useState<TravelMode | null>(null);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);

  const [trips, setTrips] = useState<TripSearchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const search = useCallback(async () => {
    const ticket = ++latest.current; // une réponse lente ne remplace pas une plus récente
    setError(null);
    setSearching(true);
    try {
      let query = supabase.from('trip_search').select('*').eq('is_mine', false).order('travel_date').limit(80);
      if (from) query = query.eq('from_city', from);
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
    } catch (e) {
      if (ticket === latest.current) setError(e instanceof Error ? e.message : 'Recherche impossible');
    } finally {
      if (ticket === latest.current) {
        setLoading(false);
        setSearching(false);
      }
    }
  }, [from, to, country, mode, verifiedOnly, within]);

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

  const activeCount = [country, from, to, within, mode].filter(Boolean).length + (verifiedOnly ? 1 : 0);
  function resetFilters() {
    setCountry(null);
    setFrom(null);
    setTo(null);
    setWithin(null);
    setMode(null);
    setVerifiedOnly(false);
  }

  // Options des filtres
  const countryOptions: Option[] = COUNTRIES.map((c) => ({ key: c, label: `${flagOf(c)}  ${c}` }));
  const fromOptions: Option[] = FRANCE.map((c) => ({ key: c.name, label: c.name }));
  const toOptions: Option[] = (country ? MAGHREB.filter((c) => c.country === country) : MAGHREB).map((c) => ({
    key: c.name,
    label: c.name,
    group: `${flagOf(c.country)} ${c.country}`,
  }));
  const modeOptions: Option[] = MODES.map((m) => ({ key: m.value, label: `${m.emoji}  ${m.label}` }));

  const countryOfTo = to ? MAGHREB.find((c) => c.name === to)?.country : null;
  const shownCountry = country ?? countryOfTo ?? null;

  const countLabel = useMemo(() => {
    if (loading) return ' ';
    if (trips.length === 0) return 'Aucun voyageur';
    return `${trips.length} voyageur${trips.length > 1 ? 's' : ''}`;
  }, [loading, trips.length]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: space.xxl * 2 }}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[1]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} colors={[colors.primary]} tintColor={colors.primary} />}>
        {/* En-tête compact en dégradé */}
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + space.md }]}>
          <Animated.Text entering={FadeInDown.duration(450)} style={styles.hello}>
            {greeting()}
            {profile?.first_name ? ` ${profile.first_name}` : ''} 👋
          </Animated.Text>
          <Animated.Text entering={FadeInDown.delay(80).duration(450)} style={styles.heroTitle}>
            Où va votre document ?
          </Animated.Text>
        </LinearGradient>

        {/* Barre de filtres (reste en haut en défilant) */}
        <View style={styles.filters}>
          <View style={styles.pills}>
            <FilterPill label="🌍 Pays" value={shownCountry ? `${flagOf(shownCountry)} ${shownCountry}` : null} onPress={() => setSheet('country')} />
            <FilterPill label="Départ" value={from ? `De ${from}` : null} onPress={() => setSheet('from')} />
            <FilterPill label="Arrivée" value={to ? `À ${to}` : null} onPress={() => setSheet('to')} />
            <FilterPill label="Dates" value={within ? WHEN.find((w) => w.key === within)?.label : null} onPress={() => setSheet('when')} />
            <FilterPill label="Transport" value={mode ? MODES.find((m) => m.value === mode)?.label : null} onPress={() => setSheet('mode')} />
            <PressableScale
              onPress={() => setVerifiedOnly((v) => !v)}
              hapticKind="select"
              scaleTo={0.95}
              accessibilityRole="switch"
              accessibilityState={{ checked: verifiedOnly }}
              style={[styles.toggle, verifiedOnly && { backgroundColor: colors.success, borderColor: colors.success }]}>
              <Text style={[styles.toggleText, verifiedOnly && { color: '#fff' }]}>✓ Vérifiés</Text>
            </PressableScale>
          </View>
          <View style={styles.resultsHeader}>
            <Text style={styles.count}>
              {countLabel}
              {searching && !loading ? '  ·  …' : ''}
            </Text>
            {activeCount > 0 ? (
              <Text style={styles.reset} onPress={resetFilters} accessibilityRole="button">
                Effacer ({activeCount})
              </Text>
            ) : null}
          </View>
        </View>

        <View style={{ paddingHorizontal: space.lg, gap: space.md }}>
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
                title="Aucun voyageur pour ces filtres"
                hint={activeCount ? 'Élargissez les filtres : la liste se met aussi à jour toute seule.' : 'Revenez bientôt : la liste se met à jour toute seule.'}
              />
              {activeCount ? <Button title="Voir tous les trajets" variant="secondary" onPress={resetFilters} /> : null}
            </Animated.View>
          ) : (
            <Appear>
              <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
                {trips.map((t, i) => (
                  <TripRow
                    key={t.id}
                    trip={t}
                    last={i === trips.length - 1}
                    onPress={() => router.push({ pathname: '/demander/[tripId]', params: { tripId: t.id } })}
                  />
                ))}
              </Card>
            </Appear>
          )}
        </View>
      </ScrollView>

      <OptionSheet
        visible={sheet === 'country'}
        title="Pays d'arrivée"
        allLabel="Tous les pays"
        options={countryOptions}
        selected={country}
        onSelect={(k) => {
          setCountry(k);
          if (k && to && MAGHREB.find((c) => c.name === to)?.country !== k) setTo(null);
        }}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'from'}
        title="Ville de départ (France)"
        allLabel="Toutes les villes"
        options={fromOptions}
        selected={from}
        onSelect={setFrom}
        onClose={() => setSheet(null)}
        searchable
      />
      <OptionSheet
        visible={sheet === 'to'}
        title="Ville d'arrivée"
        allLabel={country ? `Tout le pays (${country})` : 'Toutes les villes'}
        options={toOptions}
        selected={to}
        onSelect={setTo}
        onClose={() => setSheet(null)}
        searchable
      />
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
  hero: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: 2 },
  hello: { color: 'rgba(255,255,255,0.88)', fontSize: 15, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.5 },
  filters: {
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
