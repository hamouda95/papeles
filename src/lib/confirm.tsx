// Fenêtre de confirmation commune au web et au mobile, pour toutes les actions
// irréversibles (annuler, accepter, refuser, remise, livraison).
// Utilisation : confirmAction(titre, message, action, libellé, { tone }).
// <ConfirmHost /> est monté une fois à la racine de l'app.
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, ZoomIn } from 'react-native-reanimated';

import { haptic } from '@/components/motion';
import { Button } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';

type Tone = 'danger' | 'primary';
type Request = {
  title: string;
  message?: string;
  confirmLabel: string;
  tone: Tone;
  onConfirm: () => void | Promise<void>;
};

let show: ((r: Request) => void) | null = null;
let showToast: ((text: string) => void) | null = null;

// Petit message de confirmation en bas de l'écran (« Demande envoyée ✓ »)
export function toast(text: string) {
  showToast?.(text);
}

export function confirmAction(
  title: string,
  message: string | undefined,
  onConfirm: () => void | Promise<void>,
  confirmLabel = 'Confirmer',
  options: { tone?: Tone } = {},
) {
  const request = { title, message, onConfirm, confirmLabel, tone: options.tone ?? 'danger' };
  if (show) show(request);
  else onConfirm(); // filet de sécurité si l'hôte n'est pas monté
}

export function ConfirmHost() {
  const [req, setReq] = useState<Request | null>(null);
  const [busy, setBusy] = useState(false);
  const [toastText, setToastText] = useState<{ id: number; text: string } | null>(null);

  useEffect(() => {
    show = (r) => {
      haptic('warning');
      setReq(r);
    };
    showToast = (text) => {
      haptic('success');
      setToastText({ id: Date.now(), text });
    };
    return () => {
      show = null;
      showToast = null;
    };
  }, []);

  useEffect(() => {
    if (!toastText) return;
    const t = setTimeout(() => setToastText(null), 3200);
    return () => clearTimeout(t);
  }, [toastText]);

  async function confirm() {
    if (!req) return;
    setBusy(true);
    try {
      await req.onConfirm();
    } finally {
      setBusy(false);
      setReq(null);
    }
  }

  return (
    <>
      {toastText ? (
        <Animated.View
          key={toastText.id}
          entering={FadeInDown.springify().damping(16)}
          exiting={FadeOut.duration(200)}
          pointerEvents="none"
          style={styles.toast}
          role="status"
          accessibilityLiveRegion="polite">
          <Text style={styles.toastText}>{toastText.text}</Text>
        </Animated.View>
      ) : null}
    <Modal visible={!!req} transparent animationType="none" onRequestClose={() => {
        if (!busy) setReq(null);
      }}>
      {req ? (
        <Animated.View entering={FadeIn.duration(150)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => {
              if (!busy) setReq(null);
            }} accessibilityLabel="Fermer" />
          <Animated.View entering={ZoomIn.springify().damping(18)} style={styles.sheet} accessibilityRole="alert">
            <Text style={styles.title}>{req.title}</Text>
            {req.message ? <Text style={styles.message}>{req.message}</Text> : null}
            <View style={{ gap: space.sm, marginTop: space.sm }}>
              <Button
                title={req.confirmLabel}
                variant={req.tone === 'danger' ? 'danger' : 'primary'}
                onPress={confirm}
                loading={busy}
              />
              <Button title="Retour" variant="secondary" onPress={() => setReq(null)} disabled={busy} />
            </View>
          </Animated.View>
        </Animated.View>
      ) : null}
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 30, 28, 0.45)',
    justifyContent: 'center',
    padding: space.lg,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: space.xl,
    gap: space.sm,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  message: { fontSize: 16, lineHeight: 23, color: colors.textMuted },
  toast: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    bottom: 100,
    zIndex: 200,
    alignSelf: 'center',
    maxWidth: 440,
    backgroundColor: colors.text,
    borderRadius: radius.lg,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  toastText: { color: '#fff', fontSize: 15, fontWeight: '700', textAlign: 'center' },
});
