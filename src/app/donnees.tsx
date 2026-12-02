// « Vos données » : ce que Papeles garde, qui le voit, combien de temps,
// et suppression du compte.
import { router } from 'expo-router';
import { useState } from 'react';

import { DataContent } from '@/components/data-content';
import { Button, Card, ErrorText, Label, Muted, Screen } from '@/components/ui';
import { colors, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';

export default function Donnees() {
  const { session, signOut } = useAuth();
  const [error, setError] = useState<string | null>(null);

  function deleteAccount() {
    setError(null);
    confirmAction(
      'Supprimer votre compte ?',
      'Vos trajets ouverts seront annulés (les expéditeurs sont prévenus), vos demandes en attente aussi. Votre profil, vos messages et vos alertes seront effacés. C’est définitif.',
      async () => {
        const { error } = await supabase.rpc('delete_my_account');
        if (error) {
          setError(error.message);
          return;
        }
        await signOut();
        router.replace('/connexion');
      },
      'Supprimer définitivement',
      { tone: 'danger' },
    );
  }

  return (
    <Screen>
      <DataContent />

      {session ? (
      <Card>
        <Label>Supprimer mon compte</Label>
        <Muted>Impossible tant qu’un document est confié (demande acceptée ou remise) : terminez ou annulez d’abord cet échange.</Muted>
        <ErrorText message={error} />
        <Button title="Supprimer mon compte" variant="danger" onPress={deleteAccount} />
      </Card>
      ) : null}
    </Screen>
  );
}
