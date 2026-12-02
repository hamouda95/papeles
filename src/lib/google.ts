// Connexion « Continuer avec Google » via Supabase Auth.
// - Mobile : la page Google s'ouvre dans un navigateur intégré, puis revient
//   dans l'app sur papeles://auth avec les jetons de session dans l'URL.
// - Web : redirection classique ; le client Supabase lit la session au retour.
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { DEMO, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

// Lit access_token / refresh_token (dans le # ou le ?) de l'URL de retour
function tokensFrom(url: string) {
  const out: Record<string, string> = {};
  const part = url.includes('#') ? url.split('#')[1] : (url.split('?')[1] ?? '');
  for (const pair of part.split('&')) {
    const [k, v] = pair.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v ?? '');
  }
  return out;
}

export async function signInWithGoogle(): Promise<string | null> {
  if (DEMO) {
    await supabase.auth.signInWithOAuth({ provider: 'google' });
    return null;
  }
  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
    });
    return error ? error.message : null;
  }

  const redirectTo = Linking.createURL('auth');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
  });
  if (error || !data?.url) return error?.message ?? 'Connexion Google indisponible';

  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return null; // fermé par l'utilisateur : rien à signaler

  const params = tokensFrom(res.url);
  if (params.error_description) return params.error_description.replace(/\+/g, ' ');
  if (!params.access_token || !params.refresh_token) return 'Connexion Google interrompue, réessayez.';
  const { error: sessionError } = await supabase.auth.setSession({
    access_token: params.access_token,
    refresh_token: params.refresh_token,
  });
  return sessionError ? sessionError.message : null;
}
