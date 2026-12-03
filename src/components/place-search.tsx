// Champ de recherche de lieu « à la Google Flights » : on commence à taper,
// les villes (et les pays, pour l'arrivée) sont suggérées en dessous.
// Insensible aux accents et aux majuscules : « bejaia » trouve « Béjaïa ».
import { type ComponentRef, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { colors, radius, space } from '@/constants/theme';
import { Globe, MapPin, PlaneLanding, PlaneTakeoff } from '@/components/lucide';
import { anim } from '@/components/motion';

export type Place = { kind: 'city' | 'country'; name: string; country: string; aliases?: string[] };

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();

type Props = {
  icon: 'depart' | 'arrivee';
  placeholder: string;
  places: Place[];
  allPlaces?: Place[]; // tous les lieux, pour expliquer pourquoi une ville tapée n'est pas proposée
  excludedHint?: string;
  clearInset?: number; // place à laisser à droite du ✕ (bouton ⇅ de la recherche)
  value: Place | null;
  onChange: (p: Place | null) => void;
  flagOf: (country: string) => string;
};

// À égalité, les pays et villes les plus demandés passent devant
const PRIORITY = [
  'France', 'Algérie', 'Maroc', 'Tunisie', 'Belgique', 'Espagne', 'Italie', 'Sénégal', "Côte d'Ivoire",
  'Allemagne', 'Suisse', 'Royaume-Uni', 'Mali', 'Cameroun', 'Égypte',
  'Paris', 'Lyon', 'Marseille', 'Alger', 'Oran', 'Tunis', 'Casablanca', 'Dakar', 'Abidjan', 'Bruxelles',
  'Madrid', 'Barcelone', 'Milan', 'Rome', 'Londres', 'Genève', 'Montréal', 'Francfort', 'Berlin', 'Amsterdam',
  'Toulouse', 'Nice', 'Lille', 'Bordeaux', 'Constantine', 'Sfax', 'Sousse', 'Rabat', 'Marrakech', 'Tanger', 'Bamako',
];
const rank = (p: Place) => {
  const i = PRIORITY.indexOf(p.name);
  if (i >= 0) return i;
  const j = PRIORITY.indexOf(p.country);
  return j >= 0 ? 100 + j : 1000;
};

export function PlaceSearch({ icon, placeholder, places, allPlaces, excludedHint, clearInset = 0, value, onChange, flagOf }: Props) {
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const suggestions = useMemo(() => {
    const q = fold(text);
    const scored = places
      .map((p) => {
        const name = fold(p.name);
        const country = fold(p.country);
        let score = -1;
        if (!q) score = p.kind === 'country' ? 3 : 1;
        else if (name === q) score = 6;
        else if (name.startsWith(q)) score = 4; // pays et villes à égalité : la popularité tranche (Madrid avant Madagascar)
        else if (p.aliases?.some((a) => fold(a).startsWith(q))) score = 3; // « tlemsen », « تلمسان », « Casa »
        else if (name.includes(q)) score = 2;
        else if (p.kind === 'city' && country.startsWith(q)) score = 1;
        return { p, score };
      })
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score || rank(a.p) - rank(b.p));
    return scored.slice(0, 3).map((x) => x.p); // 3 suggestions à la fois
  }, [places, text]);

  // Lieu tapé qui existe mais de l'autre côté (ex. « France » depuis Madrid) : on l'explique,
  // même si d'autres suggestions apparaissent (Franceville…)
  const sideBlocked = (() => {
    const q = fold(text);
    if (!q || !excludedHint || !allPlaces) return false;
    const allowed = new Set(places.map((p) => `${p.kind}|${p.name}|${p.country}`));
    return allPlaces.some(
      (p) =>
        !allowed.has(`${p.kind}|${p.name}|${p.country}`) &&
        (fold(p.name) === q || (p.kind === 'country' && fold(p.name).startsWith(q)) || (q.length >= 4 && fold(p.name).startsWith(q))),
    );
  })();

  function pick(p: Place) {
    onChange(p);
    setText('');
    setOpen(false);
    input.current?.blur();
  }

  // Met en gras la partie tapée dans la suggestion
  function highlight(name: string) {
    const q = fold(text);
    const i = q ? fold(name).indexOf(q) : -1;
    if (i < 0) return <Text style={styles.sugName}>{name}</Text>;
    return (
      <Text style={styles.sugName}>
        {name.slice(0, i)}
        <Text style={{ fontWeight: '900', color: colors.primary }}>{name.slice(i, i + q.length)}</Text>
        {name.slice(i + q.length)}
      </Text>
    );
  }

  const shown = value ? (value.kind === 'country' ? `${value.name} (toutes les villes)` : value.name) : '';

  return (
    // Le champ ouvert passe au premier plan : la liste flotte par-dessus le reste
    <View style={{ zIndex: open ? 50 : 1, elevation: open ? 12 : 0 }}>
      <View style={[styles.field, open && styles.fieldFocused]}>
        <View style={{ width: 22, flexShrink: 0, alignItems: 'center' }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {icon === 'depart' ? <PlaneTakeoff size={20} color={colors.primary} /> : <PlaneLanding size={20} color={colors.primary} />}
        </View>
        <TextInput
          ref={input}
          value={open ? text : shown}
          onChangeText={(t) => {
            setText(t);
            setOpen(true);
          }}
          onFocus={() => {
            setText('');
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          placeholder={value && open ? shown : placeholder}
          placeholderTextColor={colors.textMuted}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
          onSubmitEditing={() => suggestions[0] && pick(suggestions[0])}
          style={styles.input}
          accessibilityLabel={placeholder}
        />
        {value && !open ? (
          <Pressable
            onPress={() => onChange(null)}
            hitSlop={14}
            accessibilityRole="button"
            accessibilityLabel={`Effacer ${placeholder}`}
            style={{ marginRight: clearInset }}>
            <Text style={styles.clear}>✕</Text>
          </Pressable>
        ) : null}
      </View>

      {open && suggestions.length ? (
        <Animated.View entering={anim.in()} style={styles.list}>
          {sideBlocked ? (
            <Text style={[styles.sugHint, { padding: space.md, paddingBottom: space.xs, color: colors.accent }]} accessibilityLiveRegion="polite">
              {excludedHint}
            </Text>
          ) : null}
          {suggestions.map((p) => (
            <Pressable
              key={`${p.kind}-${p.name}-${p.country}`}
              onPress={() => pick(p)}
              style={({ pressed }) => [styles.sug, pressed && { backgroundColor: colors.background }]}
              accessibilityRole="button">
              {p.kind === 'country' ? (
                flagOf(p.country) ? (
                  <Text style={styles.sugIcon}>{flagOf(p.country)}</Text>
                ) : (
                  <View style={{ width: 28, alignItems: 'center' }}>
                    <Globe size={20} color={colors.textMuted} />
                  </View>
                )
              ) : (
                <View style={{ width: 28, alignItems: 'center' }}>
                  <MapPin size={20} color={colors.textMuted} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                {highlight(p.name)}
                <Text style={styles.sugHint}>{p.kind === 'country' ? 'Toutes les villes du pays' : p.country}</Text>
              </View>
            </Pressable>
          ))}
        </Animated.View>
      ) : open && text ? (
        <View style={styles.list}>
          <Text style={[styles.sugHint, { padding: space.md }]} accessibilityLiveRegion="polite">
            {excludedHint && allPlaces?.some((p) => [p.name, ...(p.aliases ?? [])].some((n) => fold(n).startsWith(fold(text))))
              ? excludedHint
              : `Aucune ville ne correspond à «\u00A0${text}\u00A0». Vérifiez l'orthographe ou tapez le pays.`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 50,
    paddingHorizontal: space.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  fieldFocused: { borderColor: colors.primary },
  icon: { fontSize: 18 },
  input: { flex: 1, minWidth: 0, fontSize: 16, fontWeight: '700', color: colors.text, paddingVertical: 12, outlineStyle: 'none' } as object,
  clear: { fontSize: 16, color: colors.textMuted, fontWeight: '700', paddingHorizontal: 4 },
  list: {
    position: 'absolute',
    top: 56,
    left: 0,
    right: 0,
    zIndex: 60,
    elevation: 12,
    shadowColor: '#0B3B38',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  sug: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingVertical: 10 },
  sugIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  sugName: { fontSize: 16, fontWeight: '600', color: colors.text },
  sugHint: { fontSize: 12, color: colors.textMuted },
});
