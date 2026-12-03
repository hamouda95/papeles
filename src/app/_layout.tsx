import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type PropsWithChildren } from 'react';
import { Platform, View } from 'react-native';

import { colors } from '@/constants/theme';
import { NotificationBanner } from '@/components/notification-banner';
import { OfflineBanner } from '@/components/offline-banner';
import { ConfirmHost } from '@/lib/confirm';
import { AuthProvider, useAuth } from '@/lib/auth';
import { useLayoutWidth, WIDE_WEB } from '@/lib/layout';
import { initTextSize } from '@/lib/text-size';
// Une erreur dans un écran affiche un message avec « Réessayer » au lieu d'une page blanche
export { ErrorBoundary } from 'expo-router';

import { NotificationsProvider } from '@/lib/notifications';
import { usePushNavigation } from '@/lib/push';

SplashScreen.preventAutoHideAsync();
initTextSize();

function RootNavigator() {
  const { loading, session, profile } = useAuth();
  const signedIn = !!session;
  const profileComplete = !!profile?.first_name && !!profile?.last_name;
  // Toucher une notification push ouvre directement le bon écran
  usePushNavigation(!loading && signedIn && profileComplete);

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
        {/* Retour de la connexion Google : utile seulement tant qu'on n'est pas connecté.
            Une fois la session ouverte, le routeur part de lui-même vers Bienvenue ou l'accueil. */}
        <Stack.Screen name="auth" options={{ headerShown: false, animation: 'fade' }} />
      </Stack.Protected>

      {/* Connecté mais profil incomplet */}
      <Stack.Protected guard={signedIn && !profileComplete}>
        <Stack.Screen name="bienvenue" options={{ headerShown: false }} />
      </Stack.Protected>

      {/* Connecté avec profil complet */}
      <Stack.Protected guard={signedIn && profileComplete}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Accueil' }} />
        <Stack.Screen name="nouveau-trajet" options={{ presentation: 'modal', title: 'Nouveau trajet' }} />
        <Stack.Screen name="demander/[tripId]" options={{ presentation: 'modal', title: 'Demander' }} />
        <Stack.Screen name="conversation/[requestId]" options={{ title: 'Conversation', headerBackTitle: 'Retour' }} />
        <Stack.Screen name="verification" options={{ title: 'Vérification', headerBackTitle: 'Retour' }} />
        <Stack.Screen name="soutenir" options={{ presentation: 'modal', title: 'Soutenir' }} />
        <Stack.Screen name="regles" options={{ presentation: 'modal', title: 'Règles et responsabilités' }} />
        <Stack.Screen name="donnees" options={{ presentation: 'modal', title: 'Vos données' }} />
        <Stack.Screen name="a-propos" options={{ presentation: 'modal', title: 'Qui sommes-nous' }} />
      </Stack.Protected>
    </Stack>
  );
}

// Version web sur une fenêtre étroite : colonne centrée façon téléphone.
// Sur grand écran (tablette, ordinateur), l'app prend toute la largeur comme
// sur une tablette Android : contenu centré sur une largeur de lecture.
function WebFrame({ children }: PropsWithChildren) {
  const width = useLayoutWidth();
  if (Platform.OS !== 'web') return <>{children}</>;
  // Même arbre dans les deux cas : passer d'une largeur à l'autre ne remet pas l'app à zéro
  const wide = width >= WIDE_WEB;
  return (
    <View style={{ flex: 1, backgroundColor: wide ? colors.background : '#E7EEEC', alignItems: 'center' }}>
      <View
        style={{
          flex: 1,
          width: '100%',
          maxWidth: wide ? undefined : 480,
          backgroundColor: colors.background,
          overflow: 'hidden',
          boxShadow: wide ? undefined : '0 0 40px rgba(15, 110, 104, 0.12)',
        }}>
        {children}
      </View>
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <NotificationsProvider>
        <StatusBar style="dark" />
        <WebFrame>
          <RootNavigator />
          <NotificationBanner />
          <OfflineBanner />
          <ConfirmHost />
        </WebFrame>
      </NotificationsProvider>
    </AuthProvider>
  );
}
