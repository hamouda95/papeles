// Modifier son prénom / nom depuis le Profil. Changer de nom retire le badge
// « vérifié » (la base le fait) : on le dit avant d'enregistrer.
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, ErrorText, Input, Muted } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { toast } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';

const VALID = /^[\p{L}][\p{L}\p{M} '’-]{1,39}$/u;

export function EditName() {
  const { profile, session, refreshProfile } = useAuth();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState(profile?.first_name ?? '');
  const [last, setLast] = useState(profile?.last_name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return (
      <Text
        accessibilityRole="button"
        onPress={() => {
          setFirst(profile?.first_name ?? '');
          setLast(profile?.last_name ?? '');
          setOpen(true);
        }}
        style={{ color: colors.primary, fontWeight: '700', paddingVertical: space.xs }}>
        Modifier mon nom
      </Text>
    );
  }

  async function save() {
    setError(null);
    if (!VALID.test(first.trim()) || !VALID.test(last.trim())) {
      setError('Prénom et nom : des lettres seulement, 40 caractères au plus.');
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from('profiles')
      .update({ first_name: first.trim(), last_name: last.trim() })
      .eq('id', session!.user.id);
    setBusy(false);
    if (error) return setError(error.message);
    await refreshProfile();
    setOpen(false);
    toast('Nom mis à jour');
  }

  return (
    <View style={{ gap: space.sm }}>
      <Input value={first} onChangeText={setFirst} placeholder="Prénom" maxLength={40} accessibilityLabel="Prénom" />
      <Input value={last} onChangeText={setLast} placeholder="Nom" maxLength={40} accessibilityLabel="Nom" />
      {profile?.verified ? <Muted>Attention : changer de nom retire le badge « vérifié ». Il faudra refaire la vérification.</Muted> : null}
      <ErrorText message={error} />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title="Annuler" variant="secondary" onPress={() => setOpen(false)} style={{ flex: 1 }} />
        <Button title="Enregistrer" onPress={save} loading={busy} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
