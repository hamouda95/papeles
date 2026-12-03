// Tablette / grand écran : le contenu garde une largeur de lecture
// confortable et se centre ; les fonds (dégradés) restent pleine largeur.
import { PixelRatio, Platform, useWindowDimensions } from 'react-native';

import { space } from '@/constants/theme';
import { usePageZoom } from '@/lib/text-size';

export const READABLE_WIDTH = 760;
// En dessous, la version web s'affiche dans une colonne de téléphone centrée
export const WIDE_WEB = 768;

// Largeur utile en points de mise en page (sur le web, tient compte de l'agrandissement du texte)
export function useLayoutWidth() {
  const { width } = useWindowDimensions();
  const zoom = usePageZoom();
  return width / zoom;
}

// Marge horizontale à appliquer pour centrer une colonne de READABLE_WIDTH
export function useGutter(base: number = space.lg) {
  const width = useLayoutWidth();
  // Version web étroite : l'app est déjà dans une colonne de téléphone
  if (Platform.OS === 'web' && width < WIDE_WEB) return base;
  return Math.max(base, (width - READABLE_WIDTH) / 2 + base);
}

// Écran étroit ou texte très agrandi (réglage du téléphone ou du navigateur) :
// on empile ce qui tenait sur une ligne, au lieu de tronquer.
export function useCompact(limit = 340) {
  const width = useLayoutWidth();
  return width / PixelRatio.getFontScale() < limit;
}
