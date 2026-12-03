import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { AppState, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Handshake, Heart, Lock, Plane, type LucideIcon } from '@/components/lucide';
import { AboutContent } from '@/components/about-content';
import { FlightAnimation } from '@/components/flight-animation';
import { PressableScale } from '@/components/motion';
import { Button, Card, ErrorText, Input, Label, Muted } from '@/components/ui';
import { APP_NAME, SLOGAN } from '@/constants/brand';
import { colors, gradient, radius, shadow, space } from '@/constants/theme';
import { signInWithGoogle } from '@/lib/google';
import { extractCode, OTP_LENGTH, OTP_MAX } from '@/lib/otp';
import { DEMO, supabase } from '@/lib/supabase';
import { useGutter } from '@/lib/layout';

const PROMISES: { icon: LucideIcon; text: string }[] = [
  { icon: Plane, text: 'Des voyageurs bénévoles relient l’Europe et l’Afrique, dans les deux sens' },
  { icon: Handshake, text: 'Rendez-vous dans un lieu public, enveloppe ouverte' },
  { icon: Lock, text: 'Initiales seulement, ni photo ni sexe affichés' },
  { icon: Heart, text: 'Gratuit, sans publicité' },
];

// Bouton « Continuer avec Google », aux couleurs recommandées par Google
function GoogleButton({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  return (
    <PressableScale
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel="Continuer avec Google"
      style={[styles.google, loading && { opacity: 0.6 }]}>
      <Text style={styles.googleG}>G</Text>
      <Text style={styles.googleText}>{loading ? 'Connexion…' : 'Continuer avec Google'}</Text>
    </PressableScale>
  );
}

// Connexion sans mot de passe : on reçoit un code à 6 chiffres par e-mail.
// Pour simplifier la saisie :
//  - iPhone : suggestion automatique du code au-dessus du clavier (Mail) + bouton « Coller » natif sans alerte
//  - Android : le code copié est détecté au retour dans l'app
//  - partout : bouton « Coller le code », validation automatique dès 6 chiffres
//  - lien direct /connexion?email=…&code=… (version web)
export default function Connexion() {
  const params = useLocalSearchParams<{ email?: string; code?: string }>();
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState(extractCode(params.code) ?? '');
  const [step, setStep] = useState<'email' | 'code'>(params.email && params.code ? 'code' : 'email');
  const [loading, setLoading] = useState(false);
  const [about, setAbout] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastTried = useRef<string | null>(null);
  const insets = useSafeAreaInsets();
  const gutter = useGutter(space.xl);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function google() {
    setError(null);
    setGoogleLoading(true);
    const message = await signInWithGoogle();
    setGoogleLoading(false);
    if (message) setError(message);
    // Si OK, le layout racine bascule automatiquement vers l'écran suivant.
  }
  const pasted = useRef(false); // un code collé est complet, quelle que soit sa longueur

  async function sendCode() {
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Adresse e-mail invalide.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true },
    });
    setLoading(false);
    if (error) setError(error.message);
    else {
      setCode('');
      lastTried.current = null;
      setStep('code');
    }
  }

  const verifyCode = useCallback(
    async (value: string) => {
      setError(null);
      setLoading(true);
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: value,
        type: 'email',
      });
      setLoading(false);
      if (error) setError('Code incorrect ou expiré.');
      // Si OK, le layout racine bascule automatiquement vers l'écran suivant.
    },
    [email],
  );

  // Validation automatique dès que les 6 chiffres sont là (une seule tentative par code)
  useEffect(() => {
    const complete = code.length === OTP_LENGTH || code.length === OTP_MAX || (pasted.current && code.length >= 6);
    if (step === 'code' && complete && lastTried.current !== code) {
      pasted.current = false;
      lastTried.current = code;
      verifyCode(code);
    }
  }, [code, step, verifyCode]);

  // Saisie : on accepte aussi un collage du genre « Votre code : 123456 »
  function onChangeCode(text: string) {
    // Collage depuis le clavier : plusieurs caractères arrivent d'un coup
    const found = text.length - code.length > 1 ? extractCode(text) : null;
    if (found) {
      pasted.current = true;
      setCode(found);
    } else {
      setCode(text.replace(/\D/g, '').slice(0, OTP_MAX));
    }
  }

  const pasteFromClipboard = useCallback(async (silent = false) => {
    try {
      const found = extractCode(await Clipboard.getStringAsync());
      if (found) {
        pasted.current = true;
        setCode(found);
      }
      else if (!silent) setError('Aucun code dans le presse-papiers. Copiez-le depuis l’e-mail.');
    } catch {
      if (!silent) setError('Impossible de lire le presse-papiers : saisissez le code à la main.');
    }
  }, []);

  // Android : quand on revient dans l'app après avoir copié le code, on le colle tout seul.
  // (Pas sur iPhone : la lecture déclencherait une alerte « Autoriser le collage ? »,
  //  ni sur le web où le navigateur demande aussi la permission.)
  useEffect(() => {
    if (Platform.OS !== 'android' || step !== 'code') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') pasteFromClipboard(true);
    });
    return () => sub.remove();
  }, [step, pasteFromClipboard]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1 }}>
        <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + space.xl, paddingHorizontal: gutter }]}>
          <Animated.Text entering={FadeInDown.delay(80).duration(500)} style={styles.appName}>
            {APP_NAME}
          </Animated.Text>
          <Animated.Text entering={FadeInDown.delay(160).duration(500)} style={styles.slogan}>
            {SLOGAN}
          </Animated.Text>
          <Animated.View entering={FadeInDown.delay(200).duration(600)} style={{ marginTop: space.md }}>
            <FlightAnimation />
          </Animated.View>
          <View style={{ gap: space.sm, marginTop: space.lg, alignSelf: 'stretch' }}>
            {PROMISES.map((p, i) => (
              <Animated.View key={p.text} entering={FadeInDown.delay(240 + i * 70).duration(450)} style={styles.promise}>
                <p.icon size={20} color="#fff" strokeWidth={2} aria-hidden />
                <Text style={styles.promiseText}>{p.text}</Text>
              </Animated.View>
            ))}
          </View>
        </LinearGradient>

        <Animated.View entering={FadeInDown.delay(300).springify().damping(18)} style={[styles.sheet, { paddingHorizontal: gutter }]}>
        {DEMO ? (
          <Card style={{ backgroundColor: colors.warningSoft }}>
            <Muted>Démonstration, données fictives : « Continuer avec Google » ou n'importe quel e-mail puis n'importe quel code à 6 chiffres.</Muted>
          </Card>
        ) : null}

        {step === 'email' ? (
          <View style={{ gap: space.md }}>
            <GoogleButton onPress={google} loading={googleLoading} />
            <View style={styles.divider}>
              <View style={styles.rule} />
              <Muted>ou avec votre e-mail</Muted>
              <View style={styles.rule} />
            </View>
            <Label>Votre adresse e-mail</Label>
            <Input
              value={email}
              onChangeText={setEmail}
              placeholder="vous@exemple.fr"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />
            <ErrorText message={error} />
            <Button title="Recevoir un code par e-mail" variant="secondary" onPress={sendCode} loading={loading} />
            <Muted style={{ textAlign: 'center', fontSize: 13 }}>
              Pas de mot de passe : vous recevez un code à 6 chiffres. En continuant, vous acceptez les règles de
              Papeles.
            </Muted>
          </View>
        ) : (
          <View style={{ gap: space.md }}>
            <Label>Code reçu par e-mail</Label>
            <Muted>
              Envoyé à {email}. Copiez le code dans l'e-mail puis revenez ici : il sera collé et vérifié
              automatiquement.
            </Muted>
            <Input
              value={code}
              onChangeText={onChangeCode}
              placeholder="• • • • • •"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              autoFocus
              style={{ fontSize: 24, letterSpacing: 8, textAlign: 'center', fontWeight: '700' }}
            />

            {Platform.OS === 'ios' && Clipboard.isPasteButtonAvailable ? (
              // Bouton système d'Apple : colle sans afficher d'alerte de permission
              <Clipboard.ClipboardPasteButton
                onPress={(data) => {
                  if (data.type !== 'text') return;
                  const found = extractCode(data.text);
                  if (found) {
                    pasted.current = true;
                    setCode(found);
                  }
                  else setError('Aucun code dans le presse-papiers.');
                }}
                acceptedContentTypes={['plain-text']}
                backgroundColor={colors.primarySoft}
                foregroundColor={colors.primary}
                cornerStyle="medium"
                displayMode="iconAndLabel"
                style={{ height: 50, width: '100%' }}
              />
            ) : (
              <Button title="📋 Coller le code" variant="secondary" onPress={() => pasteFromClipboard()} />
            )}

            <ErrorText message={error} />
            <Button
              title="Se connecter"
              onPress={() => verifyCode(code)}
              loading={loading}
              disabled={code.length < 6}
            />
            <Button title="Renvoyer un code" variant="secondary" onPress={sendCode} disabled={loading} />
            <Button title="Changer d'adresse" variant="secondary" onPress={() => setStep('email')} />
          </View>
        )}
        <Text
          accessibilityRole="link"
          onPress={() => setAbout(true)}
          style={{ color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: space.sm, marginTop: 'auto' }}>
          Qui sommes-nous · mentions légales
        </Text>
        </Animated.View>
      </ScrollView>
      <Modal visible={about} animationType="slide" onRequestClose={() => setAbout(false)}>
        <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: space.lg, paddingTop: insets.top + space.lg, gap: space.lg }}>
          <AboutContent />
          <Button title="Fermer" variant="secondary" onPress={() => setAbout(false)} />
        </ScrollView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: space.xl,
    paddingBottom: space.xxl + space.lg,
    alignItems: 'center',
    overflow: 'hidden',
    gap: space.xs,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  appName: { color: '#fff', fontSize: 38, fontWeight: '800', letterSpacing: -1 },
  slogan: { color: '#fff', fontSize: 16, fontStyle: 'italic', textAlign: 'center', opacity: 0.95 },
  promise: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: 'rgba(0,0,0,0.12)',
    borderRadius: radius.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
  },
  promiseText: { color: '#fff', fontSize: 15, fontWeight: '600', flex: 1 },
  sheet: {
    marginTop: -space.xl,
    backgroundColor: colors.background,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: space.xl,
    gap: space.md,
    flexGrow: 1,
  },
  google: {
    minHeight: 54,
    borderRadius: radius.pill,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#DADCE0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.md,
    ...shadow.card,
  },
  googleG: { fontSize: 22, fontWeight: '900', color: '#4285F4' },
  googleText: { fontSize: 16, fontWeight: '700', color: '#1F1F1F' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginVertical: space.xs },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
});
