// Alertes « Me prévenir » : la base envoie une notification (push, + 1 e-mail par
// jour au plus) dès qu'un voyageur publie un trajet qui correspond.
import { supabase } from './supabase';
import type { TripAlert } from './types';

// Raccourcis proposés dans Profil (toute l'Europe et l'Afrique restent possibles depuis Rechercher)
export const ALERT_COUNTRIES = ['France', 'Belgique', 'Espagne', 'Algérie', 'Maroc', 'Tunisie', 'Sénégal', 'Côte d\'Ivoire', 'Mali'] as const;
export type AlertCountry = string;
export type NewAlert = { from_country: AlertCountry | null; from_city: string | null; to_city: string | null; to_country: AlertCountry };

export function alertLabel(a: Pick<TripAlert, 'from_city' | 'to_city' | 'to_country'> & { from_country?: string | null }) {
  const to = a.to_city ?? `${a.to_country} (toutes les villes)`;
  const from = a.from_city ?? a.from_country;
  return from ? `${from} → ${to}` : `Vers ${to}`;
}

export async function listAlerts(): Promise<TripAlert[]> {
  const { data } = await supabase.from('trip_alerts').select('*').order('created_at', { ascending: false });
  return (data ?? []) as TripAlert[];
}

export async function createAlert(a: NewAlert) {
  const { error } = await supabase.from('trip_alerts').insert(a);
  if (!error) return null;
  if (error.code === '23505') return 'Vous avez déjà cette alerte.';
  if (/row-level security/i.test(error.message)) return '10 alertes au maximum : supprimez-en une dans Profil.';
  return error.message;
}

export async function deleteAlert(id: string) {
  const { error } = await supabase.from('trip_alerts').delete().eq('id', id);
  return error?.message ?? null;
}
