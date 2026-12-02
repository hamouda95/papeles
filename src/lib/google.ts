// Connexion « Continuer avec Google » via Supabase Auth.
// - Mobile : la page Google s'ouvre dans un navigateur intégré, puis revient
//   dans l'app sur papeles://auth avec les jetons de session dans l'URL.
// - Web : redirection classique ; le client Supabase lit la session au retour.
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { DEMO, supabase } from './supabase';

WebBrowser.maybeCompleteAuthSession();

// Lit les paramètres de l'adresse de retour (après ? et #)
function paramsFrom(url: string) {
  const out: Record<string, string> = {};
  const parts = [url.split('?')[1]?.split('#')[0] ?? '', url.split('#')[1] ?? ''];
  for (const part of parts)
    for (const pair of part.split('&')) {
      const [k, v] = pair.split('=');
      if (k) out[decodeURIComponent(k)] = decodeURIComponent((v ?? '').replace(/\+/g, ' '));
    }
  return out;
}

let exchanging: Promise<string | null> | null = null;

// Termine la connexion à partir de l'adresse de retour papeles://auth?code=…
// (appelé par signInWithGoogle ET par l'écran /auth : un seul échange a lieu)
export async function completeSessionFromUrl(url: string): Promise<string | null> {
  const params = paramsFrom(url);
  if (params.error_description) return params.error_description;
  return completeWithParams(params);
}

export async function completeWithParams(params: Record<string, string | undefined>): Promise<string | null> {
  if (params.error_description) return params.error_description;
  const { data: current } = await supabase.auth.getSession();
  if (current.session) return null;
  if (params.code) {
    exchanging ??= supabase.auth
      .exchangeCodeForSession(params.code)
      .then(({ error }) => (error ? error.message : null))
      .finally(() => setTimeout(() => (exchanging = null), 1000));
    const message = await exchanging;
    const { data: after } = await supabase.auth.getSession();
    return after.session ? null : message;
  }
  if (params.access_token && params.refresh_token) {
    const { error } = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    return error ? error.message : null;
  }
  return null;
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

  const message = await completeSessionFromUrl(res.url);
  if (message) return message;
  const { data: current } = await supabase.auth.getSession();
  return current.session ? null : 'Connexion Google interrompue, réessayez.';
}
