// Côté expéditeur : le code de remise (à montrer au voyageur au rendez-vous)
// et, pour le destinataire, le lien de suivi et son code de réception.
import { useEffect, useState } from 'react';
import { Share, Text, View } from 'react-native';

import { KeyRound } from '@/components/lucide';
import { Button, Muted } from '@/components/ui';
import { trackUrl } from '@/constants/brand';
import { colors, radius, space } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

type Codes = { handover_code: string; delivery_code: string; track_token: string };

const spaced = (c: string) => `${c.slice(0, 3)} ${c.slice(3)}`;

export function HandoverCodes({ requestId, status, recipient }: { requestId: string; status: string; recipient: string | null }) {
  const [codes, setCodes] = useState<Codes | null>(null);

  useEffect(() => {
    supabase
      .rpc('my_request_codes', { p_request_id: requestId })
      .then(({ data }) => setCodes(((data as Codes[] | null) ?? [])[0] ?? null));
  }, [requestId, status]);

  if (!codes) return null;
  const of = recipient ? `de ${recipient}` : 'du destinataire';
  const to = recipient ? `à ${recipient}` : 'au destinataire';

  async function share() {
    if (!codes) return;
    await Share.share({
      message:
        `Bonjour ${recipient ?? ''}, un voyageur Papeles vous apporte un document.\n` +
        `Suivez-le ici : ${trackUrl(codes.track_token)}\n` +
        `Quand il vous le remet, donnez-lui votre code : ${spaced(codes.delivery_code)}`,
    }).catch(() => {});
  }

  return (
    <View style={{ gap: space.sm }}>
      {status === 'acceptee' ? (
        <View style={box}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
            <KeyRound size={18} color={colors.primary} aria-hidden />
            <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>Votre code de remise</Text>
            <Text style={codeStyle} accessibilityLabel={`Code de remise : ${codes.handover_code.split('').join(' ')}`}>
              {spaced(codes.handover_code)}
            </Text>
          </View>
          <Muted>Au rendez-vous, une fois l’enveloppe vérifiée ensemble, donnez ce code au voyageur. Pas avant.</Muted>
        </View>
      ) : null}
      <View style={box}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <KeyRound size={18} color={colors.primary} aria-hidden />
          <Text style={{ color: colors.text, fontWeight: '700', flex: 1 }}>Code de réception {of}</Text>
          <Text style={codeStyle} accessibilityLabel={`Code de réception : ${codes.delivery_code.split('').join(' ')}`}>
            {spaced(codes.delivery_code)}
          </Text>
        </View>
        <Muted>Envoyez le lien de suivi {to} : il y verra le trajet et ce code, à donner au voyageur à l’arrivée.</Muted>
        <Button title={`Envoyer le lien ${to}`} variant="secondary" onPress={share} />
      </View>
    </View>
  );
}

const box = { gap: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: colors.primarySoft } as const;
const codeStyle = { fontSize: 20, fontWeight: '800', letterSpacing: 2, color: colors.primary, fontVariant: ['tabular-nums'] } as const;
