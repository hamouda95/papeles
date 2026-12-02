// Règles, responsabilités et « Que faire si… » : répond aux questions que se
// posent les nouveaux venus avant de porter ou de confier un document.
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button, Card, Label, Muted, Title } from '@/components/ui';
import { colors, space } from '@/constants/theme';

const SECTIONS: { title: string; items: string[] }[] = [
  {
    title: 'Ce qu’on transporte',
    items: [
      'Uniquement des documents papier personnels : actes, procurations, diplômes, dossiers administratifs, courriers.',
      'Jamais d’argent, de carte bancaire, de chèque, de médicament, d’objet ni de colis.',
      'L’enveloppe est remise ouverte : le voyageur vérifie le contenu et le photographie (photo supprimée à l’arrivée).',
    ],
  },
  {
    title: 'La remise',
    items: [
      'Toujours dans un lieu public : gare, aéroport, port. Jamais au domicile de quelqu’un.',
      'Vous ne voyez que les initiales de l’autre personne jusqu’au rendez-vous confirmé. Les numéros de téléphone et e-mails sont masqués dans les messages jusque-là.',
      'Le voyageur peut refuser à tout moment, même au rendez-vous : en cas de doute sur le contenu, refusez.',
    ],
  },
  {
    title: 'À la douane',
    items: [
      'Des documents papier personnels, dans une enveloppe ouverte, ne posent en général pas de difficulté.',
      'Si l’on vous interroge : montrez l’enveloppe ouverte et la photo de la remise dans l’app, et dites la vérité (vous rendez service, sans contrepartie).',
      'Les règles varient selon les pays : en cas de doute sur un document, ne le prenez pas.',
    ],
  },
  {
    title: 'Responsabilités',
    items: [
      'Papeles met en relation des particuliers. Ce n’est ni un transporteur ni un service postal.',
      'Le voyageur est bénévole : il fait de son mieux mais ne peut pas être tenu responsable d’une perte, d’un vol, d’un retard ou d’une saisie.',
      'Pour un document irremplaçable, gardez une copie (certifiée si possible) avant de le confier.',
      'Service gratuit : le voyageur ne reçoit ni argent ni cadeau. Toute demande de paiement doit être signalée.',
    ],
  },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Le voyageur ne vient pas au rendez-vous',
    a: 'Écrivez-lui dans la conversation. Sans réponse, annulez la demande et cherchez un autre voyageur ; signalez-le si besoin (menu ⋯ de la conversation).',
  },
  {
    q: 'Le document est perdu ou n’arrive pas',
    a: 'Contactez d’abord le voyageur, puis écrivez-nous avec la référence de la demande. Faites refaire le document auprès de l’administration : c’est pour cela qu’on garde une copie.',
  },
  {
    q: 'Quelqu’un me demande de l’argent ou un objet',
    a: 'Refusez et signalez la personne (menu ⋯ › Signaler). Vous pouvez aussi la bloquer.',
  },
  {
    q: 'L’enveloppe contient autre chose que des papiers',
    a: 'Refusez la remise, même au dernier moment. Ne transportez jamais ce que vous n’avez pas vu.',
  },
  {
    q: 'Que veut dire « vérifié » ?',
    a: 'La personne a envoyé une pièce d’identité et un selfie, comparés par l’équipe. Les images sont supprimées dès la décision.',
  },
];

export function RulesContent() {
  return (
    <>
      <Title subtitle="Ce qu’il faut savoir avant de porter ou de confier un document.">Règles et responsabilités</Title>

      {SECTIONS.map((s) => (
        <Card key={s.title}>
          <Label>{s.title}</Label>
          {s.items.map((it) => (
            <View key={it} style={styles.item}>
              <Text style={styles.bullet} importantForAccessibility="no" accessibilityElementsHidden>
                •
              </Text>
              <Muted style={{ flex: 1 }}>{it}</Muted>
            </View>
          ))}
        </Card>
      ))}

      <Card>
        <Label>Que faire si…</Label>
        {FAQ.map((f) => (
          <View key={f.q} style={{ gap: 2, paddingVertical: space.xs }}>
            <Text style={styles.q} accessibilityRole="header">
              {f.q}
            </Text>
            <Muted>{f.a}</Muted>
          </View>
        ))}
        <Button
          title="Écrire à l’équipe"
          variant="secondary"
          onPress={() => Linking.openURL(`mailto:contact.papeles@gmail.com?subject=${encodeURIComponent('Aide Papeles')}`)}
        />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', gap: space.sm },
  bullet: { color: colors.primary, fontWeight: '900', fontSize: 15, lineHeight: 21 },
  q: { fontSize: 15, fontWeight: '800', color: colors.text },
});
