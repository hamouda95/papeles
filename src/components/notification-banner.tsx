import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeOutUp, SlideInUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptic } from '@/components/motion';
import { colors, radius, space } from '@/constants/theme';
import { useNotifications } from '@/lib/notifications';

// Bannière en haut de l'écran quand une notification arrive pendant que l'app est ouverte.
export function NotificationBanner() {
  const { latest, dismissLatest } = useNotifications();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (latest) haptic('success');
  }, [latest]);
  if (!latest) return null;

  function open() {
    dismissLatest();
    if (latest!.request_id && latest!.kind !== 'demande_recue' && latest!.kind !== 'demande_refusee' && latest!.kind !== 'demande_annulee') {
      router.push({ pathname: '/conversation/[requestId]', params: { requestId: latest!.request_id } });
    } else if (latest!.kind === 'alerte_trajet') {
      router.push('/');
    } else if (latest!.kind.startsWith('identite')) {
      router.push('/profil');
    } else {
      router.push('/demandes');
    }
  }

  return (
    <Animated.View
      key={latest.id}
      entering={SlideInUp.springify().damping(16)}
      exiting={FadeOutUp.duration(200)}
      pointerEvents="box-none"
      style={{ position: 'absolute', top: insets.top + space.sm, left: space.md, right: space.md, zIndex: 100 }}>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${latest.title}. ${latest.body}`}
        style={{
          backgroundColor: colors.text,
          borderRadius: radius.lg,
          padding: space.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
        }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
            {latest.title}
          </Text>
          <Text style={{ color: '#C9D3D1', fontSize: 13 }} numberOfLines={2}>
            {latest.body}
          </Text>
        </View>
        <Pressable onPress={dismissLatest} hitSlop={12} accessibilityLabel="Fermer">
          <Text style={{ color: '#C9D3D1', fontSize: 18 }}>✕</Text>
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}
