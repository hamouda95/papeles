// Filtres compacts façon « slicers » : une pastille par filtre (Pays ▾, Départ ▾…),
// qui ouvre une feuille de choix en bas de l'écran (avec recherche pour les villes).
import { type ReactNode, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PressableScale } from '@/components/motion';
import { colors, radius, space } from '@/constants/theme';

export type Option = { key: string; label: string; group?: string; hint?: string };

export function FilterPill({ label, value, onPress }: { label: string; value?: string | null; onPress: () => void }) {
  const active = !!value;
  return (
    <PressableScale
      onPress={onPress}
      hapticKind="select"
      scaleTo={0.95}
      accessibilityRole="button"
      accessibilityLabel={active ? `${label} : ${value}. Modifier` : `Filtrer par ${label}`}
      style={[styles.pill, active && styles.pillActive]}>
      <Text style={[styles.pillText, active && { color: '#fff' }]} numberOfLines={1}>
        {active ? value : label}
      </Text>
      <Text style={[styles.caret, active && { color: '#fff' }]}>▾</Text>
    </PressableScale>
  );
}

type SheetProps = {
  visible: boolean;
  title: string;
  options: Option[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  onClose: () => void;
  searchable?: boolean;
  allLabel?: string;
};

export function OptionSheet({ visible, title, options, selected, onSelect, onClose, searchable, allLabel = 'Tous' }: SheetProps) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
  }, [options, query]);

  function pick(key: string | null) {
    onSelect(key);
    setQuery('');
    onClose();
  }

  let lastGroup: string | undefined;
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      {visible ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fermer" />
          <Animated.View entering={SlideInDown.springify().damping(20)} style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
            <View style={styles.handle} />
            <Text style={styles.title}>{title}</Text>
            {searchable ? (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Rechercher une ville…"
                placeholderTextColor={colors.textMuted}
                style={styles.search}
                autoCorrect={false}
              />
            ) : null}
            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              <Row label={allLabel} selected={selected === null} onPress={() => pick(null)} />
              {filtered.map((o) => {
                const header = o.group && o.group !== lastGroup ? o.group : null;
                lastGroup = o.group;
                return (
                  <View key={o.key}>
                    {header ? <Text style={styles.group}>{header}</Text> : null}
                    <Row label={o.label} hint={o.hint} selected={selected === o.key} onPress={() => pick(o.key)} />
                  </View>
                );
              })}
              {filtered.length === 0 ? <Text style={styles.hint}>Aucun résultat</Text> : null}
            </ScrollView>
          </Animated.View>
        </Animated.View>
      ) : null}
    </Modal>
  );
}

// Feuille générique en bas de l'écran (calendrier, heures…)
export function BottomSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      {visible ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Fermer" />
          <Animated.View entering={SlideInDown.springify().damping(20)} style={[styles.sheet, { paddingBottom: insets.bottom + space.lg }]}>
            <View style={styles.handle} />
            <Text style={styles.title}>{title}</Text>
            {children}
          </Animated.View>
        </Animated.View>
      ) : null}
    </Modal>
  );
}

function Row({ label, hint, selected, onPress }: { label: string; hint?: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.background }]}>
      <Text style={[styles.rowText, selected && { color: colors.primary, fontWeight: '800' }]}>{label}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      {selected ? <Text style={{ color: colors.primary, fontSize: 18, fontWeight: '900' }}>✓</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 200,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { fontSize: 14, fontWeight: '700', color: colors.text },
  caret: { fontSize: 12, color: colors.textMuted },
  backdrop: { flex: 1, backgroundColor: 'rgba(10, 30, 28, 0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    gap: space.sm,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: space.xs },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  search: {
    minHeight: 46,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    paddingHorizontal: space.md,
    fontSize: 16,
    color: colors.text,
  },
  group: { fontSize: 12, fontWeight: '800', color: colors.textMuted, textTransform: 'uppercase', marginTop: space.md, marginBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.xs },
  rowText: { flex: 1, fontSize: 16, color: colors.text, fontWeight: '600' },
  hint: { fontSize: 13, color: colors.textMuted },
});
