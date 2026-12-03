import type { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/motion';
import { colors, radius, shadow, space } from '@/constants/theme';
import { useGutter } from '@/lib/layout';

export function Screen({ children, scroll = true }: PropsWithChildren<{ scroll?: boolean }>) {
  const gutter = useGutter();
  const body = scroll ? (
    <ScrollView contentContainerStyle={[styles.screenContent, { paddingHorizontal: gutter }]} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.screenContent, { flex: 1, paddingHorizontal: gutter }]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      {body}
    </SafeAreaView>
  );
}

export function Title({ children, subtitle }: { children: ReactNode; subtitle?: string }) {
  return (
    <View style={{ gap: space.xs, marginBottom: space.sm }}>
      <Text style={styles.title}>{children}</Text>
      {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
    </View>
  );
}

export function Label({ children }: PropsWithChildren) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Muted({ children, style }: PropsWithChildren<{ style?: object }>) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

// Liste à puces : un seul style dans toute l'app (puce verte alignée, texte qui
// retombe sous le texte et non sous la puce). Le lecteur d'écran lit une liste.
export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <View role="list" style={{ gap: space.xs }}>
      {items.map((it, i) => (
        <View key={i} role="listitem" style={styles.bulletRow}>
          <Text style={styles.bullet} importantForAccessibility="no" accessibilityElementsHidden aria-hidden>
            •
          </Text>
          <Text style={[styles.muted, { flex: 1 }]}>{it}</Text>
        </View>
      ))}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.textMuted} {...props} style={[styles.input, props.style]} />;
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
};

export function Button({ title, onPress, variant = 'primary', loading, disabled, style, accessibilityLabel }: ButtonProps) {
  const isDisabled = disabled || loading;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!isDisabled, busy: !!loading }}
      onPress={onPress}
      disabled={isDisabled}
      style={[
        styles.button,
        variant === 'primary' && { backgroundColor: colors.primary, ...shadow.primary },
        variant === 'secondary' && { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
        variant === 'danger' && { backgroundColor: colors.dangerSoft },
        isDisabled && { opacity: 0.55 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#fff' : colors.primary} />
      ) : (
        <Text
          style={[
            styles.buttonText,
            variant === 'primary' && { color: '#fff' },
            variant === 'secondary' && { color: colors.text },
            variant === 'danger' && { color: colors.danger },
          ]}>
          {title}
        </Text>
      )}
    </PressableScale>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: ViewStyle }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Chip({ label, selected, onPress }: { label: string; selected?: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={onPress}
      hapticKind="select"
      scaleTo={0.94}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      aria-selected={!!selected}
      style={[styles.chip, selected && { backgroundColor: colors.text, borderColor: colors.text }]}>
      <Text style={[styles.chipText, selected && { color: '#fff' }]}>{label}</Text>
    </PressableScale>
  );
}

export function ChipRow({ children }: PropsWithChildren) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
      {children}
    </ScrollView>
  );
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'warning' | 'danger' }) {
  const bg = { neutral: colors.primarySoft, success: colors.successSoft, warning: colors.warningSoft, danger: colors.dangerSoft }[tone];
  const fg = { neutral: colors.primary, success: colors.success, warning: colors.accent, danger: colors.danger }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{label}</Text>
    </View>
  );
}

export function ErrorText({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
      {message}
    </Text>
  );
}

export function Empty({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {hint ? <Muted style={{ textAlign: 'center' }}>{hint}</Muted> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bulletRow: { flexDirection: 'row', gap: space.sm },
  bullet: { color: colors.primary, fontWeight: '900', fontSize: 15, lineHeight: 21 },
  screen: { flex: 1, backgroundColor: colors.background },
  screenContent: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  title: { fontSize: 30, fontWeight: '800', color: colors.text, letterSpacing: -0.5 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted, lineHeight: 20 },
  input: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  buttonText: { fontSize: 16, fontWeight: '700', letterSpacing: 0.2 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: { fontSize: 14, color: colors.text, fontWeight: '600' },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  badgeText: { fontSize: 12, fontWeight: '600' },
  error: { color: colors.danger, fontSize: 14 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: colors.text },
});
