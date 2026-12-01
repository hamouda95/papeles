import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, Card, ErrorText, Input, Label, Muted, Screen, Title } from '@/components/ui';
import { APP_NAME, PITCH, SLOGAN } from '@/constants/brand';
import { colors, space } from '@/constants/theme';
import { extractCode, OTP_LENGTH, OTP_MAX } from '@/lib/otp';
import { DEMO, supabase } from '@/lib/supabase';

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
  const [error, setError] = useState<string | null>(null);
  const lastTried = useRef<string | null>(null);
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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ height: space.xxl }} />
        <Title subtitle={SLOGAN}>{APP_NAME}</Title>
        <Muted>{PITCH}</Muted>
        {DEMO ? (
          <Card style={{ backgroundColor: colors.warningSoft, borderColor: colors.warningSoft }}>
            <Muted>Version de démonstration, données fictives : saisissez n'importe quel e-mail, puis n'importe quel code à 6 chiffres.</Muted>
          </Card>
        ) : null}

        {step === 'email' ? (
          <View style={{ gap: space.md }}>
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
            <Button title="Recevoir un code" onPress={sendCode} loading={loading} />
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
              placeholder="123456"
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
      </Screen>
    </KeyboardAvoidingView>
  );
}
