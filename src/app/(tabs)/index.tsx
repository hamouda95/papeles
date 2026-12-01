import { LinearGradient } from 'expo-linear-gradient';
import { setStatusBarStyle } from 'expo-status-bar';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CityPicker } from '@/components/city-picker';
import { Appear, PressableScale, Skeleton } from '@/components/motion';
import { flagOf, TripCard } from '@/components/trip-card';
import { Button, Card, Chip, ChipRow, Empty, ErrorText } from '@/components/ui';
import { SLOGAN } from '@/constants/brand';
import { colors, gradient, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { useNotifications } from '@/lib/notifications';
import { FRANCE, MAGHREB, toIsoDate, type City } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { TripSearchRow } from '@/lib/types';

const COUNTRIES = ['Algérie', 'Maroc', 'Tunisie'] as const;
const WHEN = [
  { key: 'all', label: 'Toutes dates', days: null },
  { key: 'week', label: 'Cette semaine', days: 7 },
  { key: 'month', label: 'Ce mois-ci', days: 31 },
] as const;
type WhenKey = (typeof WHEN)[number]['key'];

function greeting() {
  const h = new Date().getHours();
  return h < 5 || h >= 18 ? 'Bonsoir' : 'Bonjour';
}

export default function Rechercher() {
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const { tripsVersion } = useNotifications();

  const [country, setCountry] = useState<string | null>(null);
  const [when, setWhen] = useState<WhenKey>('all');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [showMore, setShowMore] = useState(false);
  const [from, setFrom] = useState<City | null>(null);
  const [to, setTo] = useState<City | null>(null);

  const [trips, setTrips] = useState<TripSearchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstLoad = useRef(true);

  const search = useCallback(async () => {
    setError(null);
    let query = supabase.from('trip_search').select('*').eq('is_mine', false).order('travel_date').limit(60);
    if (from) query = query.eq('from_city', from.name);
    if (to) query = query.eq('to_city', to.name);
    else if (country) query = query.eq('to_country', country);
    if (verifiedOnly) query = query.eq('traveler_verified', true);
    const days = WHEN.find((w) => w.key === when)?.days;
    if (days) {
      const limit = new Date();
      limit.setDate(limit.getDate() + days);
      query = query.lte('travel_date', toIsoDate(limit));
    }
    const { data, error } = await query;
    setLoading(false);
    firstLoad.current = false;
    if (error) setError(error.message);
    else setTrips((data ?? []) as TripSearchRow[]);
  }, [from, to, country, verifiedOnly, when]);

  // Relance à chaque retour sur l'onglet, à chaque filtre, et dès qu'un trajet change (en direct)
  useFocusEffect(
    useCallback(() => {
      search();
    }, [search, tripsVersion]),
  );

  // Texte de la barre d'état en blanc sur le dégradé, en sombre ailleurs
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

  const activeAdvanced = (from ? 1 : 0) + (to ? 1 : 0);
  const anyFilter = !!country || when !== 'all' || verifiedOnly || activeAdvanced > 0;
  function resetFilters() {
    setCountry(null);
    setWhen('all');
    setVerifiedOnly(false);
    setFrom(null);
    setTo(null);
  }

  const countLabel = useMemo(() => {
    if (loading) return ' ';
    if (trips.length === 0) return 'Aucun voyageur';
    return `${trips.length} voyageur${trips.length > 1 ? 's' : ''} ${trips.length > 1 ? 'disponibles' : 'disponible'}`;
  }, [loading, trips.length]);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ paddingBottom: space.xxl * 2 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={[colors.primary]} />}>
      {/* En-tête en dégradé */}
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + space.lg }]}>
        <Animated.Text entering={FadeInDown.duration(500)} style={styles.hello}>
          {greeting()}
          {profile?.first_name ? ` ${profile.first_name}` : ''} 👋
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(80).duration(500)} style={styles.heroTitle}>
          Où va votre document ?
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(160).duration(500)} style={styles.heroSub}>
          {SLOGAN}
        </Animated.Text>

        {/* Pays de destination : gros boutons drapeaux */}
        <Animated.View entering={FadeInDown.delay(240).duration(500)} style={styles.countries}>
          {COUNTRIES.map((c) => {
            const selected = country === c && !to;
            return (
              <PressableScale
                key={c}
                hapticKind="select"
                scaleTo={0.94}
                onPress={() => {
                  setTo(null);
                  setCountry(selected ? null : c);
                }}
                style={[styles.country, selected && styles.countrySelected]}>
                <Text style={styles.flag}>{flagOf(c)}</Text>
                <Text style={[styles.countryText, selected && { color: colors.primary }]}>{c}</Text>
              </PressableScale>
            );
          })}
        </Animated.View>
      </LinearGradient>

      <View style={styles.body}>
        {/* Filtres rapides */}
        <ChipRow>
          {WHEN.map((w) => (
            <Chip key={w.key} label={w.label} selected={when === w.key} onPress={() => setWhen(w.key)} />
          ))}
          <Chip label="✓ Vérifiés" selected={verifiedOnly} onPress={() => setVerifiedOnly((v) => !v)} />
          <Chip
            label={`⚙︎ Villes${activeAdvanced ? ` (${activeAdvanced})` : ''}`}
            selected={showMore || activeAdvanced > 0}
            onPress={() => setShowMore((v) => !v)}
          />
        </ChipRow>

        {showMore ? (
          <Animated.View entering={FadeInDown.springify().damping(18)}>
            <Card>
              <CityPicker label="Ville de départ" cities={FRANCE} value={from} onChange={setFrom} allowAny />
              <CityPicker
                label="Ville d'arrivée"
                cities={country ? MAGHREB.filter((c) => c.country === country) : MAGHREB}
                value={to}
                onChange={setTo}
                allowAny
              />
            </Card>
          </Animated.View>
        ) : null}

        <View style={styles.resultsHeader}>
          <Text style={styles.count}>{countLabel}</Text>
          {anyFilter ? (
            <Text style={styles.reset} onPress={resetFilters}>
              Effacer les filtres
            </Text>
          ) : null}
        </View>

        <ErrorText message={error} />

        {loading ? (
          <View style={{ gap: space.md }}>
            {[0, 1, 2].map((i) => (
              <Card key={i}>
                <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
                  <Skeleton height={44} width={44} style={{ borderRadius: 22 }} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Skeleton height={14} width="40%" />
                    <Skeleton height={12} width="30%" />
                  </View>
                </View>
                <Skeleton height={22} width="85%" />
                <Skeleton height={28} width="50%" style={{ borderRadius: radius.pill }} />
              </Card>
            ))}
          </View>
        ) : trips.length === 0 ? (
          <Animated.View entering={FadeIn}>
            <Empty
              title="Aucun voyageur pour l'instant"
              hint={anyFilter ? 'Élargissez les filtres ou revenez plus tard : la liste se met à jour toute seule.' : 'Revenez plus tard : la liste se met à jour toute seule.'}
            />
            {anyFilter ? <Button title="Voir tous les trajets" variant="secondary" onPress={resetFilters} /> : null}
          </Animated.View>
        ) : (
          <View style={{ gap: space.md }}>
            {trips.map((t, i) => {
              const ask = () => router.push({ pathname: '/demander/[tripId]', params: { tripId: t.id } });
              return (
                <Appear key={t.id} index={i}>
                  <TripCard trip={t} onPress={ask} footer={<Button title={`Confier mon document à ${t.traveler_initials}`} onPress={ask} />} />
                </Appear>
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    gap: space.xs,
  },
  hello: { color: 'rgba(255,255,255,0.85)', fontSize: 16, fontWeight: '600' },
  heroTitle: { color: '#fff', fontSize: 30, fontWeight: '800', letterSpacing: -0.6 },
  heroSub: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontStyle: 'italic' },
  countries: { flexDirection: 'row', gap: space.sm, marginTop: space.lg },
  country: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  countrySelected: { backgroundColor: '#fff', borderColor: '#fff' },
  flag: { fontSize: 28 },
  countryText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  body: { padding: space.lg, gap: space.lg },
  resultsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  count: { fontSize: 18, fontWeight: '800', color: colors.text },
  reset: { fontSize: 14, fontWeight: '600', color: colors.primary },
});
