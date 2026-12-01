import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { colors } from '@/constants/theme';
import { AuthProvider, useAuth } from '@/lib/auth';

SplashScreen.preventAutoHideAsync();

function RootNavigator() {
  const { loading, session, profile } = useAuth();
  const signedIn = !!session;
  const profileComplete = !!profile?.first_name && !!profile?.last_name;

  useEffect(() => {
    if (!loading) SplashScreen.hideAsync();
  }, [loading]);

  if (loading) return null;

  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        contentStyle: { backgroundColor: colors.background },
      }}>
      {/* Non connecté */}
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="connexion" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Connecté mais profil incomplet */}
      <Stack.Protected guard={signedIn && !profileComplete}>
        <Stack.Screen name="bienvenue" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Connecté avec profil complet */}
      <Stack.Protected guard={signedIn && profileComplete}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="nouveau-trajet" options={{ presentation: 'modal', title: 'Nouveau trajet' }} />
        <Stack.Screen name="demander/[tripId]" options={{ presentation: 'modal', title: 'Demander' }} />
        <Stack.Screen name="conversation/[requestId]" options={{ title: 'Conversation', headerBackTitle: 'Retour' }} />
        <Stack.Screen name="verification" options={{ title: 'Vérification', headerBackTitle: 'Retour' }} />
        <Stack.Screen name="soutenir" options={{ presentation: 'modal', title: 'Soutenir' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </AuthProvider>
  );
}
