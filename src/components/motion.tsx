// Animations partagées. Style « app pro » : courtes (150–250 ms), sans rebond,
// sans cascade ni titres qui glissent. Le mouvement confirme une action, il ne
// se donne pas en spectacle. Toute nouvelle animation passe par ces réglages.
import * as Haptics from 'expo-haptics';
import { useEffect, type PropsWithChildren } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  LinearTransition,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

const easeOut = Easing.out(Easing.cubic);

export const anim = {
  // apparition d'un contenu (carte, message, liste)
  in: () => FadeIn.duration(180),
  out: () => FadeOut.duration(150),
  // feuille qui monte du bas (filtres, tri)
  sheet: () => SlideInDown.duration(240).easing(easeOut),
  // réarrangement d'une liste (suppression d'un élément…)
  layout: () => LinearTransition.duration(200).easing(easeOut),
};

import { colors, radius } from '@/constants/theme';

export function haptic(kind: 'light' | 'select' | 'success' | 'warning' = 'light') {
  if (Platform.OS === 'web') return;
  if (kind === 'select') Haptics.selectionAsync().catch(() => {});
  else if (kind === 'success') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  else if (kind === 'warning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
  else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

// Apparition discrète d'une carte (fondu court, tous les éléments en même temps)
export function Appear({ children, style }: PropsWithChildren<{ index?: number; style?: StyleProp<ViewStyle> }>) {
  return (
    <Animated.View entering={anim.in()} style={style}>
      {children}
    </Animated.View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressableScaleProps = Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  hapticKind?: 'light' | 'select' | null;
};

// Pressable qui s'enfonce très légèrement au toucher (sans rebond), avec un petit retour haptique
export function PressableScale({ style, scaleTo = 0.98, hapticKind = 'light', onPressIn, onPressOut, onPress, disabled, ...rest }: PressableScaleProps) {
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        scale.value = withTiming(scaleTo, { duration: 90, easing: easeOut });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withTiming(1, { duration: 140, easing: easeOut });
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (hapticKind) haptic(hapticKind);
        onPress?.(e);
      }}
      style={[style, animated]}
    />
  );
}

// Bloc gris qui « respire » pendant le chargement
export function Skeleton({ height = 16, width = '100%', style }: { height?: number; width?: number | `${number}%`; style?: StyleProp<ViewStyle> }) {
  const opacity = useSharedValue(0.5);
  useEffect(() => {
    opacity.value = withRepeat(withTiming(1, { duration: 750 }), -1, true);
  }, [opacity]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[{ height, width, borderRadius: radius.sm, backgroundColor: colors.border }, animated, style]} />;
}
