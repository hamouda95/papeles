// Taille du texte sur la version web. Sur téléphone (Android, iOS), l'app suit
// déjà la taille de texte réglée dans le système. Sur le web, les tailles sont
// en pixels : elles ignorent le réglage « taille de police » du navigateur.
// On agrandit donc toute la page (CSS zoom) selon ce réglage du navigateur
// et selon le choix fait dans Profil, en gardant la mise en page fluide.
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

export const TEXT_SIZES = [
  { label: 'Normale', value: 1 },
  { label: 'Grande', value: 1.15 },
  { label: 'Très grande', value: 1.3 },
] as const;

const KEY = 'papeles.textSize';
const isWeb = Platform.OS === 'web' && typeof document !== 'undefined';
const listeners = new Set<() => void>();

function readChoice(): number {
  if (!isWeb) return 1;
  try {
    const v = Number(localStorage.getItem(KEY));
    return TEXT_SIZES.some((s) => s.value === v) ? v : 1;
  } catch {
    return 1;
  }
}

// Réglage « taille de police » du navigateur (16 px par défaut)
function browserScale(): number {
  if (!isWeb) return 1;
  const px = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(px) && px > 0 ? Math.min(Math.max(px / 16, 1), 2) : 1;
}

let choice = readChoice();
let zoom = 1;

function apply() {
  if (!isWeb) return;
  zoom = Math.round(browserScale() * choice * 100) / 100;
  document.body.style.setProperty('zoom', zoom === 1 ? '' : String(zoom));
  listeners.forEach((l) => l());
}

export function initTextSize() {
  apply();
}

export function setTextSize(value: number) {
  choice = value;
  try {
    localStorage.setItem(KEY, String(value));
  } catch {
    // pas de stockage : le choix vaut pour cette visite
  }
  apply();
}

// Facteur d'agrandissement de la page (1 hors web) : la largeur réellement
// disponible pour la mise en page est la largeur de la fenêtre divisée par ce facteur.
export function pageZoom() {
  return zoom;
}

export function useTextSize() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => choice,
    () => 1,
  );
}

export function usePageZoom() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => zoom,
    () => 1,
  );
}
