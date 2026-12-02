// Ce que Papeles garde, qui le voit, combien de temps (page « Vos données » et Bienvenue)
import { StyleSheet, Text, View } from 'react-native';

import { Card, Label, Muted, Title } from '@/components/ui';
import { colors, space } from '@/constants/theme';

const ROWS: { what: string; who: string; until: string }[] = [
  { what: 'E-mail', who: 'Vous seul (et l’équipe pour vous répondre)', until: 'Jusqu’à la suppression du compte' },
  { what: 'Prénom et nom', who: 'Les autres voient vos initiales, puis votre prénom et l’initiale du nom au rendez-vous confirmé', until: 'Jusqu’à la suppression du compte' },
  { what: 'Trajets et demandes', who: 'Les personnes concernées par l’échange', until: 'Jusqu’à la suppression du compte' },
  { what: 'Messages', who: 'Les deux participants de la conversation', until: 'Jusqu’à la suppression du compte' },
  { what: 'Photos du contenu, vocaux, PDF', who: 'Les deux participants', until: 'Supprimés dès l’arrivée confirmée ou l’annulation' },
  { what: 'Pièce d’identité et selfie', who: 'L’équipe, pour la vérification seulement', until: 'Supprimés dès la décision' },
  { what: 'Avis reçus', who: 'Les membres avec qui vous échangez', until: 'Jusqu’à la suppression du compte' },
];

export function DataContent() {
  return (
    <>
      <Title subtitle="Ce que Papeles garde, qui le voit, et pour combien de temps.">Vos données</Title>

      <Card>
        {ROWS.map((r, i) => (
          <View key={r.what} style={[styles.row, i < ROWS.length - 1 && styles.sep]}>
            <Text style={styles.what}>{r.what}</Text>
            <Muted>Visible par : {r.who}</Muted>
            <Muted>Conservé : {r.until}</Muted>
          </View>
        ))}
      </Card>

      <Card>
        <Label>Où et comment</Label>
        <Muted>Les données sont hébergées à Paris par Supabase et chiffrées en transit. Aucune publicité, aucune revente.</Muted>
        <Muted>Prestataires techniques : Gmail pour les e-mails, Expo et Google (Firebase) pour les notifications, Google pour la connexion « Continuer avec Google ».</Muted>
        <Muted>Pas de photo de profil, pas de sexe, pas de date de naissance : nous ne les demandons pas.</Muted>
        <Muted>Vous pouvez demander une copie de vos données ou poser une question à contact.papeles@gmail.com.</Muted>
      </Card>

    </>
  );
}

const styles = StyleSheet.create({
  row: { gap: 2, paddingVertical: space.sm },
  sep: { borderBottomWidth: 1, borderBottomColor: colors.border },
  what: { fontSize: 15, fontWeight: '800', color: colors.text },
});
