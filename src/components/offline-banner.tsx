// Bandeau « Hors ligne » : visible tant que le téléphone n'a plus de réseau,
// puis « Connexion rétablie » quelques secondes. Annoncé au lecteur d'écran.
import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WifiOff } from '@/components/lucide';
import { colors, radius, space } from '@/constants/theme';

export function OfflineBanner() {
  const net = useNetworkState();
  const insets = useSafeAreaInsets();
  const offlineNow = net.isConnected === false || net.isInternetReachable === false;
  const [offline, setOffline] = useState(false);
  const [back, setBack] = useState(false);
  const wasOffline = useRef(false);

  useEffect(() => {
    // Petite attente : évite un clignotement lors d'un changement de réseau (Wi-Fi → 4G)
    const t = setTimeout(() => {
      setOffline(offlineNow);
      if (offlineNow) {
        wasOffline.current = true;
        setBack(false);
      } else if (wasOffline.current) {
        wasOffline.current = false;
        setBack(true);
      }
    }, offlineNow ? 1500 : 0);
    return () => clearTimeout(t);
  }, [offlineNow]);

  useEffect(() => {
    if (!back) return;
    const t = setTimeout(() => setBack(false), 3000);
    return () => clearTimeout(t);
  }, [back]);

  if (!offline && !back) return null;
  return (
    <Animated.View
      entering={FadeInUp.duration(250)}
      exiting={FadeOutUp.duration(250)}
      pointerEvents="none"
      style={{ position: 'absolute', top: insets.top + space.xs, left: 0, right: 0, alignItems: 'center', zIndex: 120 }}>
      <View
        accessibilityLiveRegion="polite"
        role="status"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
          backgroundColor: offline ? colors.text : colors.primary,
          borderRadius: radius.lg,
          paddingVertical: space.sm,
          paddingHorizontal: space.md,
          maxWidth: '92%',
        }}>
        {offline ? <WifiOff size={18} color="#fff" aria-hidden /> : null}
        <Text style={{ color: '#fff', fontWeight: '700', flexShrink: 1 }}>
          {offline ? 'Hors ligne : vérifiez votre réseau. L’app se met à jour dès son retour.' : 'Connexion rétablie'}
        </Text>
      </View>
    </Animated.View>
  );
}
