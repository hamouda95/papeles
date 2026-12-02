// Retour de la connexion Google : Android rouvre l'app sur papeles://auth#access_token=…
// On termine la connexion avec les jetons de l'adresse, puis on part vers l'accueil.
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { completeSessionFromUrl } from '@/lib/google';

export default function AuthCallback() {
  const url = Linking.useLinkingURL();
  const { session } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (url) completeSessionFromUrl(url).then(setError);
  }, [url]);

  // Dès que la session existe (ou après 4 s), on quitte cet écran
  useEffect(() => {
    if (session) {
      router.replace('/');
      return;
    }
    const t = setTimeout(() => router.replace('/'), 4000);
    return () => clearTimeout(t);
  }, [session]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl, backgroundColor: colors.background }}>
      {error ? (
        <>
          <Text style={{ color: colors.danger, textAlign: 'center', fontSize: 16 }}>{error}</Text>
          <Button title="Retour" onPress={() => router.replace('/')} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.primary} size="large" />
          <Text style={{ color: colors.textMuted, fontSize: 16 }}>Connexion en cours…</Text>
        </>
      )}
    </View>
  );
}
