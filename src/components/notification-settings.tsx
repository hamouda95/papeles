import { useEffect, useState } from 'react';
import { Linking, Platform, Switch, Text, View } from 'react-native';

import { Button, Card, Label, Muted } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { registerForPush } from '@/lib/push';
import { supabase } from '@/lib/supabase';

// Réglages des notifications : push sur le téléphone + e-mails (désactivables).
export function NotificationSettings() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [email, setEmail] = useState<boolean | null>(null);
  const [push, setPush] = useState<'ok' | 'refused' | 'unavailable' | null>(null);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from('profiles')
      .select('email_notifications')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data, error }) => setEmail(error || !data ? null : data.email_notifications !== false));
    if (Platform.OS !== 'web') registerForPush().then(setPush);
  }, [userId]);

  async function toggleEmail(value: boolean) {
    if (!userId) return;
    setEmail(value);
    const { error } = await supabase.from('profiles').update({ email_notifications: value }).eq('id', userId);
    if (error) setEmail(!value);
  }

  return (
    <Card>
      <Label>🔔 Notifications</Label>
      {Platform.OS !== 'web' ? (
        push === 'ok' ? (
          <Muted>✅ Activées sur ce téléphone : messages, demandes et rendez-vous arrivent en direct.</Muted>
        ) : push === 'refused' ? (
          <>
            <Muted>Les notifications sont bloquées pour Papeles. Autorisez-les dans les réglages du téléphone.</Muted>
            <Button title="Ouvrir les réglages" variant="secondary" onPress={() => Linking.openSettings()} />
          </>
        ) : push === 'unavailable' ? (
          <Muted>Notifications du téléphone indisponibles pour le moment.</Muted>
        ) : null
      ) : (
        <Muted>Dans le navigateur, les alertes arrivent par e-mail. Installez l'app Android pour recevoir aussi les notifications.</Muted>
      )}
      {email !== null ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>Recevoir aussi les e-mails</Text>
          <Switch
            accessibilityLabel="Recevoir aussi les alertes par e-mail"
            value={email}
            onValueChange={toggleEmail}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.surface}
          />
        </View>
      ) : null}
    </Card>
  );
}
