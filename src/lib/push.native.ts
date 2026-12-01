// Notifications push sur téléphone (Android via FCM, iOS via APNs) avec Expo.
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { DEMO, supabase } from './supabase';

// App ouverte : la bannière interne de Papeles s'affiche déjà, donc pas de
// bannière système en double ; la notification reste dans le centre de notifications.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

let currentToken: string | null = null;

export async function registerForPush(): Promise<'ok' | 'refused' | 'unavailable'> {
  if (DEMO || !Device.isDevice) return 'unavailable';
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Messages et demandes',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#0F6E68',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return 'refused';

    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    currentToken = token;
    const { error } = await supabase.rpc('register_push_token', {
      p_token: token,
      p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
    });
    if (error) throw error;
    return 'ok';
  } catch (e) {
    console.warn('Push indisponible', e);
    return 'unavailable';
  }
}

// À la déconnexion : ce téléphone ne doit plus recevoir les notifications du compte
export async function unregisterPush() {
  if (!currentToken) return;
  await supabase.from('push_tokens').delete().eq('token', currentToken);
  currentToken = null;
}

// Toucher une notification ouvre le bon écran (conversation, demandes, profil…)
export function usePushNavigation(enabled: boolean) {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!enabled || !response) return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      Notifications.clearLastNotificationResponse();
      // petit délai : au démarrage à froid, on laisse la navigation se monter
      setTimeout(() => router.push(url as never), 50);
    }
  }, [enabled, response]);
}
