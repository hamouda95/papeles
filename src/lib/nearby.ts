// Recherche sans résultat : plutôt qu'une impasse, on propose les trajets
// les plus proches de la demande, en élargissant pas à pas :
//   1. même destination, autre ville de départ du même pays   (Sousse → Lyon  ⇒  Tunis → Lyon)
//   2. même départ, autre ville du pays d'arrivée               (Marseille → Oran ⇒ Marseille → Alger)
//   3. même pays de départ, même pays d'arrivée                 (Tunisie → France)
//   4. même destination, depuis n'importe où                    (… → Lyon)
//   5. même pays d'arrivée, depuis n'importe où                 (… → France)
import type { Place } from '@/components/place-search';

import { supabase } from './supabase';
import type { TripSearchRow } from './types';

export type NearbyGroup = { reason: string; trips: TripSearchRow[] };

type Filter = { fromCity?: string; fromCountry?: string; toCity?: string; toCountry?: string };

export async function findNearby(from: Place | null, dest: Place | null, limit = 5): Promise<NearbyGroup[]> {
  const fromCity = from?.kind === 'city' ? from.name : undefined;
  const fromCountry = from?.country;
  const toCity = dest?.kind === 'city' ? dest.name : undefined;
  const toCountry = dest?.country;

  const steps: { reason: string; f: Filter; when: boolean }[] = [
    { reason: `Vers ${toCity}, au départ d'une autre ville (${fromCountry})`, f: { fromCountry, toCity }, when: !!(fromCity && toCity) },
    { reason: `Depuis ${fromCity}, vers une autre ville (${toCountry})`, f: { fromCity, toCountry }, when: !!(fromCity && toCity) },
    { reason: `Autres villes : ${fromCountry} → ${toCountry}`, f: { fromCountry, toCountry }, when: !!(from && dest) },
    { reason: `Vers ${toCity}, au départ d'un autre pays`, f: { toCity }, when: !!(toCity && from) },
    { reason: `Autres départs vers : ${toCountry}`, f: { toCountry }, when: !!(dest && from) },
    { reason: `Départs depuis : ${fromCountry}`, f: { fromCountry }, when: !!(from && !dest) },
  ];

  const seen = new Set<string>();
  const groups: NearbyGroup[] = [];
  let count = 0;
  for (const step of steps) {
    if (!step.when || count >= limit) continue;
    let q = supabase.from('trip_search').select('*').eq('is_mine', false).order('travel_date').limit(limit);
    if (step.f.fromCity) q = q.eq('from_city', step.f.fromCity);
    if (step.f.fromCountry) q = q.eq('from_country', step.f.fromCountry);
    if (step.f.toCity) q = q.eq('to_city', step.f.toCity);
    if (step.f.toCountry) q = q.eq('to_country', step.f.toCountry);
    const { data } = await q;
    const fresh = ((data ?? []) as TripSearchRow[]).filter((t) => !seen.has(t.id)).slice(0, limit - count);
    if (!fresh.length) continue;
    fresh.forEach((t) => seen.add(t.id));
    groups.push({ reason: step.reason, trips: fresh });
    count += fresh.length;
  }
  return groups;
}
