// Icônes au trait (Lucide), en remplacement des emojis : rendu net et
// identique sur tous les téléphones, et lu correctement par les lecteurs d'écran.
import { Bus, Car, Plane, Ship, TrainFront, type LucideIcon } from 'lucide-react-native';

import { colors } from '@/constants/theme';
import type { TravelMode } from '@/lib/types';

export const MODE_ICONS: Record<TravelMode, LucideIcon> = {
  avion: Plane,
  ferry: Ship,
  bus: Bus,
  voiture: Car,
  train: TrainFront,
};

export function ModeIcon({ mode, size = 16, color = colors.textMuted }: { mode: TravelMode; size?: number; color?: string }) {
  const I = MODE_ICONS[mode] ?? Plane;
  return <I size={size} color={color} strokeWidth={2} accessibilityElementsHidden importantForAccessibility="no" />;
}
