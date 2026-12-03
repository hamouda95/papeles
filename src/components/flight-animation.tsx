// Petite scène animée de l'écran de connexion : un avion emporte une enveloppe
// de Paris vers le Maghreb, au-dessus de la Méditerranée. Tout est dessiné en
// code (SVG + reanimated) : léger, net sur tous les écrans, sans fichier vidéo.
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { Cloud, Plane } from '@/components/lucide';

const W = 320;
const H = 150;
// Arc de Paris (gauche, en haut) vers le Maghreb (droite, en bas)
const P0 = { x: 34, y: 46 };
const P1 = { x: 170, y: -26 };
const P2 = { x: 286, y: 104 };
const DURATION = 3400;
// L'animation fait défiler des liaisons de toute l'Europe vers toute l'Afrique
const ORIGINS = ['Paris', 'Bruxelles', 'Marseille', 'Madrid', 'Lyon', 'Milan'];
const DESTINATIONS = ['Alger', 'Dakar', 'Tunis', 'Casablanca', 'Abidjan', 'Bamako'];

function bezier(t: number, a: number, b: number, c: number) {
  'worklet';
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

export function FlightAnimation() {
  const progress = useSharedValue(0);
  const wave = useSharedValue(0);
  const cloud = useSharedValue(0);
  const pulse = useSharedValue(0);
  const [dest, setDest] = useState(0);

  useEffect(() => {
    progress.value = withRepeat(
      withSequence(withTiming(1, { duration: DURATION, easing: Easing.inOut(Easing.cubic) }), withDelay(700, withTiming(0, { duration: 0 }))),
      -1,
    );
    wave.value = withRepeat(withTiming(1, { duration: 2600, easing: Easing.linear }), -1);
    cloud.value = withRepeat(withTiming(1, { duration: 16000, easing: Easing.linear }), -1);
    pulse.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1);
    // Nouvelle destination à chaque vol
    const timer = setInterval(() => setDest((d) => (d + 1) % DESTINATIONS.length), DURATION + 700);
    return () => clearInterval(timer);
  }, [progress, wave, cloud, pulse]);

  // Avion + enveloppe le long de l'arc, orientés selon la trajectoire
  const plane = useAnimatedStyle(() => {
    const t = progress.value;
    const x = bezier(t, P0.x, P1.x, P2.x);
    const y = bezier(t, P0.y, P1.y, P2.y);
    const dx = 2 * (1 - t) * (P1.x - P0.x) + 2 * t * (P2.x - P1.x);
    const dy = 2 * (1 - t) * (P1.y - P0.y) + 2 * t * (P2.y - P1.y);
    // (l’emoji ✈️ pointe naturellement vers le haut à droite : +45° pour suivre la trajectoire)
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    return {
      opacity: interpolate(t, [0, 0.06, 0.92, 1], [0, 1, 1, 0]),
      transform: [{ translateX: x - 16 }, { translateY: y - 16 }, { rotate: `${angle + 45}deg` }],
    };
  });
  const arrivalGlow = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0.85, 0.95, 1], [0, 0.9, 0]),
    transform: [{ scale: interpolate(progress.value, [0.85, 1], [0.4, 1.8]) }],
  }));
  const departurePulse = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.7, 0]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.6, 2.2]) }],
  }));
  const waves = useAnimatedStyle(() => ({ transform: [{ translateX: -wave.value * 40 }] }));
  const clouds = useAnimatedStyle(() => ({ transform: [{ translateX: interpolate(cloud.value, [0, 1], [W, -120]) }] }));

  return (
    <View
      style={styles.scene}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Un avion emporte une enveloppe de l'Europe vers l'Afrique"
      importantForAccessibility="no-hide-descendants">
      {/* Nuages qui passent */}
      <Animated.View style={[styles.cloud, clouds]} aria-hidden>
        <Cloud size={26} color="#ffffff" fill="#ffffff" fillOpacity={0.35} strokeOpacity={0} />
        <View style={{ marginLeft: 50, marginTop: 18 }}>
          <Cloud size={16} color="#ffffff" fill="#ffffff" fillOpacity={0.25} strokeOpacity={0} />
        </View>
      </Animated.View>

      <Svg width={W} height={H} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="sea" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0.18" />
            <Stop offset="1" stopColor="#ffffff" stopOpacity="0.02" />
          </LinearGradient>
        </Defs>
        {/* Trajectoire en pointillés */}
        <Path
          d={`M ${P0.x} ${P0.y} Q ${P1.x} ${P1.y} ${P2.x} ${P2.y}`}
          stroke="#ffffff"
          strokeOpacity={0.55}
          strokeWidth={2}
          strokeDasharray="2 7"
          strokeLinecap="round"
          fill="none"
        />
        {/* Côtes stylisées : France en haut à gauche, Maghreb en bas à droite */}
        <Path d="M 0 30 C 20 22 40 26 58 36 C 70 44 62 58 46 62 C 30 66 12 60 0 64 Z" fill="#ffffff" fillOpacity={0.16} />
        <Path d={`M ${W} 92 C 296 90 270 98 250 112 C 232 124 214 128 196 140 L ${W} ${H} Z`} fill="#ffffff" fillOpacity={0.16} />
        <Circle cx={P0.x} cy={P0.y} r={5} fill="#ffffff" />
        <Circle cx={P2.x} cy={P2.y} r={5} fill="#FFD27A" />
      </Svg>

      {/* Mer qui ondule en bas */}
      <View style={styles.seaClip} aria-hidden>
        <Animated.View style={[styles.seaRow, waves]}>
          <Svg width={W + 80} height={22}>
            <Path
              d={Array.from({ length: Math.ceil((W + 80) / 40) }, (_, i) => `M ${i * 40} 12 q 10 -6 20 0 t 20 0`).join(' ')}
              stroke="#ffffff"
              strokeWidth={1.5}
              fill="none"
            />
          </Svg>
        </Animated.View>
      </View>

      <Animated.View style={[styles.ring, { left: P0.x - 10, top: P0.y - 10 }, departurePulse]} />
      <Animated.View style={[styles.ring, styles.ringGold, { left: P2.x - 10, top: P2.y - 10 }, arrivalGlow]} />

      <Animated.View style={[styles.plane, plane]}>
        <Plane size={24} color="#ffffff" fill="#ffffff" strokeWidth={1.5} />
      </Animated.View>

      <Text style={[styles.label, { left: P0.x - 18, top: P0.y + 10 }]}>{ORIGINS[dest]}</Text>
      <Text style={[styles.label, styles.labelGold, { right: W - P2.x - 22, top: P2.y + 10 }]}>{DESTINATIONS[dest]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { width: W, height: H + 20, alignSelf: 'center', overflow: 'hidden' },
  cloud: { position: 'absolute', top: 6, flexDirection: 'row' },
  plane: { position: 'absolute', left: 0, top: 0, width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: '#ffffff' },
  ringGold: { borderColor: '#FFD27A', backgroundColor: 'rgba(255,210,122,0.3)' },
  label: { position: 'absolute', color: '#fff', fontSize: 12, fontWeight: '800', letterSpacing: 0.3 },
  labelGold: { color: '#FFE3A8' },
  seaClip: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 22, overflow: 'hidden', opacity: 0.35 },
  seaRow: { flexDirection: 'row', width: W + 80 },
});
