// Qui sommes-nous et mentions légales (Profil, Bienvenue et page de connexion)
import { Linking, Text } from 'react-native';

import { Bullets, Card, Label, Muted, Title } from '@/components/ui';
import { APP_NAME } from '@/constants/brand';
import { colors } from '@/constants/theme';

export const CONTACT_EMAIL = 'contact.papeles@gmail.com';
const PUBLISHER = 'Mohamed Ben Makhlouf';

function Mail() {
  return (
    <Text
      accessibilityRole="link"
      style={{ color: colors.primary, fontWeight: '700' }}
      onPress={() => Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(APP_NAME)}`)}>
      {CONTACT_EMAIL}
    </Text>
  );
}

export function AboutContent() {
  return (
    <>
      <Title subtitle="Qui est derrière l’app, et ce qu’elle fait (et ne fait pas).">Qui sommes-nous</Title>

      <Card>
        <Label>Un projet de particulier</Label>
        <Muted>
          {APP_NAME} est créé et tenu par {PUBLISHER}, à titre personnel. Ce n’est pas une entreprise : pas de
          publicité, pas de revente de données, pas de commission.
        </Muted>
        <Muted>
          L’idée : beaucoup de gens font l’aller-retour entre l’Europe et l’Afrique, et beaucoup ont un acte, une
          procuration ou un diplôme à faire passer. {APP_NAME} les met en relation.
        </Muted>
      </Card>

      <Card>
        <Label>Ce que fait {APP_NAME}, et ce qu’il ne fait pas</Label>
        <Bullets
          items={[
            `${APP_NAME} met en relation des voyageurs bénévoles et des personnes qui ont un document papier à faire porter.`,
            `${APP_NAME} ne transporte rien et n’est pas un transporteur : chaque échange se fait entre membres, sous leur responsabilité.`,
            'Les règles (documents papier uniquement, enveloppe ouverte, lieu public, aucune contrepartie) s’appliquent à tous.',
          ]}
        />
      </Card>

      <Card>
        <Label>Contact</Label>
        <Muted>
          Une question, un signalement, une demande sur vos données : <Mail />
        </Muted>
      </Card>

      <Card>
        <Label>Mentions légales</Label>
        <Bullets
          items={[
            `Éditeur et responsable de la publication : ${PUBLISHER}, particulier.`,
            <>Contact : <Mail /></>,
            'Hébergement des données : Supabase Inc. (serveurs situés à Paris, France).',
            'Hébergement de la version web : Expo (650 Industries, Inc.), États-Unis.',
            'Responsable du traitement des données personnelles : l’éditeur. Détail dans « Vos données ».',
          ]}
        />
      </Card>
    </>
  );
}
