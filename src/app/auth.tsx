// Retour de la connexion Google : Android rouvre l'app sur papeles://auth?code=…
// On échange le code contre une session, puis on part vers l'accueil.
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { Button } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { completeSessionFromUrl, completeWithParams } from '@/lib/google';

export default function AuthCallback() {
  const params = useLocalSearchParams<{ code?: string; error_description?: string }>();
  const url = Linking.useLinkingURL();
  const { session } = useAuth();
  const [error, setError] = useState<string | null>(null);

  // Arrivé ici sans retour Google (ouverture normale de l'app) : écran de connexion tout de suite
  const fromGoogle = !!(params.code || params.error_description || (url && /[?#&](code|access_token|error)=/.test(url)));

  useEffect(() => {
    if (params.code || params.error_description) completeWithParams(params).then(setError);
    else if (fromGoogle && url) completeSessionFromUrl(url).then(setError);
    else if (!session) router.replace('/connexion');
  }, [params.code, params.error_description, url]); // eslint-disable-line react-hooks/exhaustive-deps

  // Connecté : direction l'accueil. Sinon, après 6 s, retour à l'écran de connexion.
  useEffect(() => {
    if (session) return; // les gardes du routeur emmènent vers Bienvenue ou l'accueil
    const t = setTimeout(() => router.replace('/connexion'), 6000);
    return () => clearTimeout(t);
  }, [session]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl, backgroundColor: colors.background }}>
      {error ? (
        <>
          <Text style={{ color: colors.danger, textAlign: 'center', fontSize: 16 }}>{error}</Text>
          <Button title="Retour" onPress={() => router.replace('/connexion')} />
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
