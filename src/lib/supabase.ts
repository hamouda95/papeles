import 'expo-sqlite/localStorage/install';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { createDemoClient } from './demo';

// EXPO_PUBLIC_DEMO=1 : l'app tourne avec des données fictives, sans Supabase.
export const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

function createRealClient(): SupabaseClient {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_KEY;
  if (!url || !key) {
    throw new Error(
      'Variables EXPO_PUBLIC_SUPABASE_URL et EXPO_PUBLIC_SUPABASE_KEY manquantes : copiez .env.example en .env (ou EXPO_PUBLIC_DEMO=1)',
    );
  }
  const client = createClient(url, key, {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      // Web : au retour de Google, la session est lue dans l'URL
      detectSessionInUrl: Platform.OS === 'web',
      // PKCE : Google renvoie un « ?code=… » (conservé par Android, contrairement au « #access_token »)
      flowType: 'pkce',
    },
  });

  // Sur mobile, on ne rafraîchit le jeton que quand l'app est au premier plan.
  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
  }
  return client;
}

export const supabase: SupabaseClient = DEMO ? (createDemoClient() as SupabaseClient) : createRealClient();
