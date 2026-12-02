// En-tête en dégradé commun aux onglets (même style que Rechercher) + page défilante.
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useCallback, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, gradient, space } from '@/constants/theme';
import { useGutter } from '@/lib/layout';

type Props = {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
};

export function HeroPage({ title, subtitle, right, children, refreshing, onRefresh }: Props) {
  const insets = useSafeAreaInsets();
  const gutter = useGutter();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: space.xxl * 2 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? (
            <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} colors={[colors.primary]} tintColor={colors.primary} />
          ) : undefined
        }>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + space.md, paddingHorizontal: gutter }]}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
            <View style={{ flex: 1 }}>
              <Animated.Text entering={FadeInDown.duration(400)} style={styles.title}>
                {title}
              </Animated.Text>
              {subtitle ? (
                <Animated.Text entering={FadeInDown.delay(60).duration(400)} style={styles.subtitle}>
                  {subtitle}
                </Animated.Text>
              ) : null}
            </View>
            {right}
          </View>
        </LinearGradient>
        <View style={[styles.body, { paddingHorizontal: gutter }]}>{children}</View>
      </ScrollView>
    </View>
  );
}

// Contrôle segmenté (Reçues / Envoyées…)
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Text
            key={o.key}
            onPress={() => onChange(o.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            aria-selected={on}
            style={[styles.segItem, on && styles.segOn]}>
            {o.label}
            {o.count ? <Text style={[styles.segCount, on && { color: colors.accent }]}>{`  ${o.count}`}</Text> : null}
          </Text>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: space.lg, paddingBottom: space.xl + space.lg },
  title: { color: '#fff', fontSize: 28, fontWeight: '900', letterSpacing: -0.6 },
  subtitle: { color: 'rgba(255,255,255,0.85)', fontSize: 15, fontWeight: '600', marginTop: 2 },
  body: { marginTop: -space.xl, paddingHorizontal: space.lg, gap: space.md },
  segment: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 999,
    padding: 4,
    shadowColor: '#0B3B38',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  segItem: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 10,
    borderRadius: 999,
    fontSize: 15,
    fontWeight: '800',
    color: colors.textMuted,
    overflow: 'hidden',
  },
  segOn: { backgroundColor: colors.text, color: '#fff' },
  segCount: { color: colors.accent, fontWeight: '900' },
});
