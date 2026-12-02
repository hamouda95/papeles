import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, ErrorText, Input, Label, Muted, Screen, Title } from '@/components/ui';
import { space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function Bienvenue() {
  const { session, refreshProfile, signOut } = useAuth();
  // Connexion Google : prénom et nom pré-remplis (modifiables)
  const meta = (session?.user.user_metadata ?? {}) as { given_name?: string; family_name?: string; full_name?: string };
  const [firstName, setFirstName] = useState((meta.given_name ?? meta.full_name?.split(' ')[0] ?? '').slice(0, 50));
  const [lastName, setLastName] = useState(
    (meta.family_name ?? meta.full_name?.split(' ').slice(1).join(' ') ?? '').slice(0, 50),
  );
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (firstName.trim().length < 2 || lastName.trim().length < 2) {
      setError('Indiquez votre prénom et votre nom.');
      return;
    }
    setLoading(true);
    const { error } = await supabase
      .from('profiles')
      .update({ first_name: firstName.trim(), last_name: lastName.trim() })
      .eq('id', session!.user.id);
    setLoading(false);
    if (error) setError(error.message);
    else await refreshProfile();
  }

  return (
    <Screen>
      <Title subtitle="Les autres utilisateurs ne verront que vos initiales jusqu'au rendez-vous confirmé. Ni photo, ni sexe : on choisit sur le trajet.">
        Bienvenue
      </Title>

      <View style={{ gap: space.md }}>
        <Label>Prénom</Label>
        <Input value={firstName} onChangeText={setFirstName} autoComplete="given-name" textContentType="givenName" />
        <Label>Nom</Label>
        <Input value={lastName} onChangeText={setLastName} autoComplete="family-name" textContentType="familyName" />
      </View>

      <Card>
        <Label>Les règles de la communauté</Label>
        <Muted>• Uniquement des documents papier (pas d'objet, d'argent, de carte bancaire ni de chèque).</Muted>
        <Muted>• L'enveloppe est remise ouverte : le voyageur vérifie le contenu.</Muted>
        <Muted>• Service 100 % bénévole : aucune contrepartie pour le voyageur, ni argent ni cadeau.</Muted>
        <Button
          title={accepted ? "✓ J'accepte ces règles" : "J'accepte ces règles"}
          variant={accepted ? 'primary' : 'secondary'}
          onPress={() => setAccepted(!accepted)}
        />
      </Card>

      <ErrorText message={error} />
      <Button title="Continuer" onPress={save} loading={loading} disabled={!accepted} />
      <Button title="Se déconnecter" variant="secondary" onPress={signOut} />
    </Screen>
  );
}
