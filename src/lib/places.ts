import type { TravelMode } from './types';

export type City = { name: string; country: string };

// Lancement : France -> Maghreb. La base accepte n'importe quelle ville,
// cette liste sert juste à garder des noms cohérents pour la recherche.
export const FRANCE: City[] = [
  'Paris', 'Lyon', 'Marseille', 'Toulouse', 'Nice', 'Bordeaux', 'Lille',
  'Nantes', 'Montpellier', 'Strasbourg', 'Mulhouse', 'Sète',
].map((name) => ({ name, country: 'France' }));

export const MAGHREB: City[] = [
  ...['Alger', 'Oran', 'Constantine', 'Annaba', 'Béjaïa', 'Tlemcen', 'Sétif'].map((name) => ({ name, country: 'Algérie' })),
  ...['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Fès', 'Oujda', 'Agadir', 'Nador'].map((name) => ({ name, country: 'Maroc' })),
  ...['Tunis', 'Djerba', 'Monastir', 'Sfax', 'Enfidha'].map((name) => ({ name, country: 'Tunisie' })),
];

export const MODES: { value: TravelMode; label: string; emoji: string }[] = [
  { value: 'avion', label: 'Avion', emoji: '✈️' },
  { value: 'ferry', label: 'Ferry', emoji: '⛴️' },
  { value: 'bus', label: 'Bus', emoji: '🚌' },
  { value: 'voiture', label: 'Voiture', emoji: '🚗' },
  { value: 'train', label: 'Train', emoji: '🚆' },
];

export const modeEmoji = (m: TravelMode) => MODES.find((x) => x.value === m)?.emoji ?? '';

export function formatDate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function toIsoDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
