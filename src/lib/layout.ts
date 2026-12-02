// Tablette / grand écran : le contenu garde une largeur de lecture
// confortable et se centre ; les fonds (dégradés) restent pleine largeur.
import { Platform, useWindowDimensions } from 'react-native';

import { space } from '@/constants/theme';

export const READABLE_WIDTH = 760;

// Marge horizontale à appliquer pour centrer une colonne de READABLE_WIDTH
export function useGutter(base: number = space.lg) {
  const { width } = useWindowDimensions();
  // Sur le web, l'app est déjà affichée dans un cadre de téléphone centré
  if (Platform.OS === 'web') return base;
  return Math.max(base, (width - READABLE_WIDTH) / 2 + base);
}
