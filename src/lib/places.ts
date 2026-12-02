import { CITY_LIST, continentOf, COUNTRY_LIST } from './geo';
import type { TravelMode } from './types';

// Toute l'Europe et toute l'Afrique (voir geo.ts). Un trajet relie toujours
// l'Europe et l'Afrique, dans un sens ou dans l'autre.
export const CITIES = CITY_LIST;

export const COUNTRIES = COUNTRY_LIST.map((c) => c.name);

// Une fois un côté choisi, l'autre champ ne propose que l'autre continent.
export function otherSide<T extends { country: string }>(list: T[], picked: { country: string } | null) {
  const side = continentOf(picked?.country);
  if (!side) return list;
  return list.filter((p) => continentOf(p.country) !== side);
}

// Lieux publics suggérés pour la remise : fréquentés, faciles à trouver,
// jamais au domicile de quelqu'un.
export const MEETING_SPOTS: Record<string, string[]> = {
  Paris: ['Gare de Lyon, hall 1', 'Gare du Nord, sous l’horloge', 'Aéroport d’Orly, terminal 1', 'Aéroport CDG, terminal 2'],
  Lyon: ['Gare Part-Dieu, hall principal', 'Aéroport Saint-Exupéry'],
  Marseille: ['Gare Saint-Charles, hall', 'Gare maritime (port de la Joliette)', 'Aéroport Marseille-Provence'],
  Toulouse: ['Gare Matabiau', 'Aéroport Toulouse-Blagnac'],
  Nice: ['Gare Nice-Ville', 'Aéroport Nice Côte d’Azur, terminal 1'],
  Bordeaux: ['Gare Saint-Jean, hall 1', 'Aéroport Bordeaux-Mérignac'],
  Lille: ['Gare Lille-Flandres', 'Gare Lille-Europe'],
  Nantes: ['Gare de Nantes, sortie nord', 'Aéroport Nantes-Atlantique'],
  Montpellier: ['Gare Saint-Roch', 'Aéroport Montpellier-Méditerranée'],
  Strasbourg: ['Gare de Strasbourg, sous la verrière'],
  Mulhouse: ['Gare de Mulhouse', 'EuroAirport Bâle-Mulhouse'],
  Sète: ['Gare maritime de Sète', 'Gare SNCF de Sète'],
  Alger: ['Aéroport Houari-Boumediene, hall départs', 'Gare maritime d’Alger', 'Grande Poste d’Alger'],
  Oran: ['Aéroport Ahmed-Ben-Bella', 'Gare maritime d’Oran', 'Place du 1er-Novembre'],
  Constantine: ['Aéroport Mohamed-Boudiaf', 'Gare de Constantine'],
  Annaba: ['Aéroport Rabah-Bitat', 'Gare maritime d’Annaba'],
  Béjaïa: ['Aéroport Abane-Ramdane', 'Gare maritime de Béjaïa'],
  Tlemcen: ['Aéroport Messali-El-Hadj', 'Gare de Tlemcen'],
  Sétif: ['Aéroport de Sétif', 'Gare routière de Sétif'],
  Casablanca: ['Aéroport Mohammed-V, terminal 1', 'Gare Casa-Voyageurs'],
  Rabat: ['Gare Rabat-Ville', 'Aéroport Rabat-Salé'],
  Marrakech: ['Aéroport Marrakech-Menara', 'Gare de Marrakech'],
  Tanger: ['Port Tanger Med, gare maritime', 'Gare Tanger-Ville', 'Aéroport Ibn-Battouta'],
  Fès: ['Aéroport Fès-Saïss', 'Gare de Fès'],
  Oujda: ['Aéroport Oujda-Angads', 'Gare d’Oujda'],
  Agadir: ['Aéroport Al-Massira', 'Gare routière d’Agadir'],
  Nador: ['Port de Beni Ansar, gare maritime', 'Aéroport Nador-Al Aroui'],
  Tunis: ['Aéroport Tunis-Carthage, hall départs', 'Port de La Goulette, gare maritime', 'Gare de Tunis-Ville'],
  Djerba: ['Aéroport Djerba-Zarzis', 'Port de Houmt Souk'],
  Monastir: ['Aéroport Monastir-Habib-Bourguiba', 'Gare de Monastir'],
  Sfax: ['Aéroport Sfax-Thyna', 'Gare de Sfax'],
  Enfidha: ['Aéroport Enfidha-Hammamet'],
  // Europe hors France
  Bruxelles: ['Gare du Midi, hall principal', 'Gare Centrale', 'Aéroport de Bruxelles-Zaventem'],
  Anvers: ['Gare d’Anvers-Central'],
  Liège: ['Gare de Liège-Guillemins'],
  Charleroi: ['Aéroport de Charleroi', 'Gare de Charleroi-Sud'],
  Madrid: ['Gare d’Atocha', 'Aéroport Madrid-Barajas, terminal 1'],
  Barcelone: ['Gare de Sants', 'Aéroport El Prat, terminal 1'],
  Algésiras: ['Port d’Algésiras, gare maritime'],
  Milan: ['Gare centrale de Milan', 'Aéroport de Malpensa'],
  Rome: ['Gare de Roma Termini', 'Aéroport de Fiumicino'],
  Gênes: ['Port de Gênes, gare maritime'],
  Londres: ['Gare de St Pancras', 'Aéroport d’Heathrow'],
  Genève: ['Gare de Cornavin', 'Aéroport de Genève'],
  Francfort: ['Gare centrale de Francfort', 'Aéroport de Francfort'],
  Amsterdam: ['Gare centrale d’Amsterdam', 'Aéroport de Schiphol'],
  // Afrique de l'Ouest et centrale
  Dakar: ['Aéroport Blaise-Diagne', 'Gare du Train Express Régional (Dakar)', 'Place de l’Indépendance'],
  Abidjan: ['Aéroport Félix-Houphouët-Boigny', 'Plateau, Cité administrative', 'Gare de Treichville'],
  Bamako: ['Aéroport Modibo-Keïta', 'Grand marché de Bamako', 'Place de l’Indépendance'],
  Ouagadougou: ['Aéroport de Ouagadougou', 'Place des Nations unies'],
  Conakry: ['Aéroport de Conakry-Gbessia', 'Port autonome de Conakry'],
  Niamey: ['Aéroport Diori-Hamani', 'Grand marché de Niamey'],
  Nouakchott: ['Aéroport Oumtounsy', 'Marché Capitale'],
  Lomé: ['Aéroport de Lomé-Tokoin', 'Grand marché de Lomé'],
  Cotonou: ['Aéroport Cardinal-Bernardin-Gantin', 'Marché Dantokpa'],
  Douala: ['Aéroport de Douala', 'Gare de Bessengue'],
  Yaoundé: ['Aéroport de Yaoundé-Nsimalen', 'Poste centrale'],
  Kinshasa: ['Aéroport de N’djili', 'Gare centrale de Kinshasa'],
  'Le Caire': ['Aéroport du Caire, terminal 2', 'Gare Ramsès'],
};

// Ville sans lieux connus : propositions génériques (toujours des lieux publics)
export function meetingSpotsFor(city: string) {
  return MEETING_SPOTS[city] ?? [`Aéroport de ${city}`, `Gare principale de ${city}`];
}

export const MODES:{ value: TravelMode; label: string; emoji: string }[] = [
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

// « mardi 8 décembre » (avec l'année si ce n'est pas l'année en cours)
export function formatDateLong(iso: string) {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const label = date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(y !== new Date().getFullYear() ? { year: 'numeric' } : {}),
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// « 14:30:00 » → « 14h30 »
export function formatTime(time: string | null | undefined) {
  if (!time) return null;
  const [h, m] = time.split(':');
  return `${Number(h)}h${m}`;
}

export function toIsoDate(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
