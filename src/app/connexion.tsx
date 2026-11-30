import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, ErrorText, Input, Label, Muted, Screen, Title } from '@/components/ui';
import { space } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

// Connexion sans mot de passe : on reçoit un code à 6 chiffres par e-mail.
// (Le SMS viendra plus tard : il nécessite un fournisseur payant type Twilio.)
export default function Connexion() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    else setStep('code');
  }

  async function verifyCode() {
    setError(null);
    setLoading(true);
    const { error } = await supabase.auth.verifyOtp({
      email: email.trim().toLowerCase(),
      token: code.trim(),
      type: 'email',
    });
    setLoading(false);
    if (error) setError('Code incorrect ou expiré.');
    // Si OK, le layout racine bascule automatiquement vers l'écran suivant.
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ height: space.xxl }} />
        <Title subtitle="Faites voyager vos documents avec des voyageurs bénévoles, de la France vers le Maghreb.">
          Relais Docs
        </Title>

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
            <Muted>Envoyé à {email}</Muted>
            <Input
              value={code}
              onChangeText={setCode}
              placeholder="123456"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
            />
            <ErrorText message={error} />
            <Button title="Se connecter" onPress={verifyCode} loading={loading} disabled={code.length < 6} />
            <Button title="Changer d'adresse" variant="secondary" onPress={() => setStep('email')} />
          </View>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}
