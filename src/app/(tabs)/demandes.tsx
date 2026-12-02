import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, LinearTransition } from 'react-native-reanimated';

import { PressableScale, Skeleton } from '@/components/motion';
import { HeroPage, Segmented } from '@/components/page-hero';
import { RequestDetails } from '@/components/request-details';
import { MemberSheet } from '@/components/member-sheet';
import { StatusTimeline } from '@/components/status-timeline';
import { TrustLine } from '@/components/trust';
import { Button, Card, Empty, ErrorText } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { confirmAction, toast } from '@/lib/confirm';
import { useNotifications } from '@/lib/notifications';
import { formatDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow, RequestStatus } from '@/lib/types';
import { ModeIcon } from '@/components/icons';
import { DemoNote } from '@/components/demo-note';

// Prochaine étape, en une phrase, selon qui regarde
function nextStep(r: MyRequestRow): string | null {
  const mine = r.direction === 'envoyee';
  switch (r.status as RequestStatus) {
    case 'en_attente':
      return mine ? 'Le voyageur doit répondre' : 'Répondez à cette demande';
    case 'acceptee':
      if (!r.meeting_place) return 'Fixez le rendez-vous dans la conversation';
      if (!r.meeting_confirmed) return r.meeting_proposed_by_me ? 'En attente de confirmation du rendez-vous' : 'Confirmez le rendez-vous proposé';
      return mine ? 'Remettez le document au rendez-vous' : 'Récupérez le document au rendez-vous';
    case 'remise':
      return mine ? 'Confirmez dès que le document est arrivé' : 'Document en route avec vous';
    case 'livree':
      return r.my_review_rating ? null : 'Laissez un avis ⭐';
    default:
      return null;
  }
}

export default function Demandes() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<'recue' | 'envoyee'>(params.tab === 'envoyee' ? 'envoyee' : 'recue');
  // Après l'envoi d'une demande, on arrive directement sur « Envoyées »
  useEffect(() => {
    if (params.tab === 'envoyee' || params.tab === 'recue') setTab(params.tab);
  }, [params.tab]);
  const [rows, setRows] = useState<MyRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [memberFor, setMemberFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { version, markAllRead } = useNotifications();

  const load = useCallback(async () => {
    setError(null);
    const { data, error } = await supabase.from('my_requests').select('*').order('created_at', { ascending: false });
    setLoading(false);
    if (error) setError(error.message);
    else setRows((data ?? []) as MyRequestRow[]);
  }, []);

  // À l'ouverture de l'onglet (et à chaque nouvelle notification) : on recharge et on marque comme lu
  useFocusEffect(
    useCallback(() => {
      load();
      markAllRead();
    }, [load, markAllRead, version]),
  );

  function respond(r: MyRequestRow, accept: boolean) {
    confirmAction(
      accept ? `Accepter la demande de ${r.counterpart_name} ?` : `Refuser la demande de ${r.counterpart_name} ?`,
      accept
        ? `${r.description} · ${r.pages} page${r.pages > 1 ? 's' : ''}. Vous pourrez ensuite discuter et fixer un lieu de rendez-vous public.`
        : 'La personne sera prévenue que vous ne pouvez pas prendre son document.',
      async () => {
        setBusyId(r.id);
        const { error } = await supabase.rpc('respond_request', { p_request_id: r.id, p_accept: accept });
        setBusyId(null);
        if (error) setError(error.message);
        else {
          if (accept) toast('Demande acceptée ✓ La conversation est ouverte.');
          load();
        }
      },
      accept ? 'Oui, accepter' : 'Oui, refuser',
      { tone: accept ? 'primary' : 'danger' },
    );
  }

  function cancel(r: MyRequestRow) {
    confirmAction(
      'Annuler cette demande ?',
      r.status === 'acceptee'
        ? `${r.counterpart_name} a déjà accepté : il ou elle sera prévenu(e). Vous pourrez refaire une demande plus tard si besoin.`
        : 'Le voyageur sera prévenu. Vous pourrez refaire une demande plus tard si besoin.',
      async () => {
        const { error } = await supabase.rpc('cancel_request', { p_request_id: r.id });
        if (error) setError(error.message);
        else load();
      },
      'Oui, annuler la demande',
    );
  }

  const visible = rows.filter((r) => r.direction === tab);
  const pendingReceived = rows.filter((r) => r.direction === 'recue' && r.status === 'en_attente').length;
  const activeSent = rows.filter((r) => r.direction === 'envoyee' && ['en_attente', 'acceptee', 'remise'].includes(r.status)).length;

  return (
    <HeroPage
      title="Demandes"
      subtitle={pendingReceived ? `${pendingReceived} demande${pendingReceived > 1 ? 's' : ''} à traiter` : 'Suivez chaque document, étape par étape'}>
      {memberFor ? <MemberSheet requestId={memberFor} visible onClose={() => setMemberFor(null)} /> : null}
      <Segmented
        options={[
          { key: 'recue', label: 'Reçues', count: rows.filter((r) => r.direction === 'recue').length },
          { key: 'envoyee', label: 'Envoyées', count: rows.filter((r) => r.direction === 'envoyee').length },
        ]}
        value={tab}
        onChange={setTab}
      />

      <DemoNote what="les demandes" />
      <ErrorText message={error} />

      {loading ? (
        [0, 1].map((i) => (
          <Card key={i} style={{ gap: space.sm }}>
            <Skeleton height={18} width="60%" />
            <Skeleton height={12} width="40%" />
            <Skeleton height={28} />
          </Card>
        ))
      ) : visible.length === 0 ? (
        <Card>
          <Empty
            title={tab === 'recue' ? 'Aucune demande reçue' : 'Aucune demande envoyée'}
            hint={tab === 'recue' ? 'Ajoutez un trajet pour recevoir des demandes.' : 'Cherchez un voyageur dans l’onglet Rechercher.'}
          />
          <Button
            title={tab === 'recue' ? '+ Ajouter un trajet' : '🔍 Chercher un voyageur'}
            variant="secondary"
            onPress={() => router.push(tab === 'recue' ? '/nouveau-trajet' : '/')}
          />
        </Card>
      ) : (
        visible.map((r, i) => {
          const next = nextStep(r);
          const open = ['acceptee', 'remise', 'livree'].includes(r.status);
          const closed = ['refusee', 'annulee'].includes(r.status);
          return (
            <Animated.View key={r.id} entering={FadeInDown.delay(i * 50).springify().damping(18)} layout={LinearTransition}>
              <Card style={closed ? { opacity: 0.75 } : undefined}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.route} numberOfLines={1}>
                      {r.from_city} → {r.to_city}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                      <ModeIcon mode={r.mode} size={14} />
                      <Text style={styles.sub}>
                        {formatDate(r.travel_date)} · {r.pages} page{r.pages > 1 ? 's' : ''}
                      </Text>
                    </View>
                  </View>
                  {r.unread_count ? (
                    <View style={styles.unread}>
                      <Text style={styles.unreadText}>💬 {r.unread_count}</Text>
                    </View>
                  ) : null}
                </View>

                <PressableScale
                  onPress={() => setMemberFor(r.id)}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  accessibilityLabel={`Voir la fiche de ${r.counterpart_name}`}
                  style={styles.person}>
                  <View style={styles.mono} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                    <Text style={styles.monoText}>{r.counterpart_name.replace(/[^A-Za-zÀ-ÿ ]/g, '').split(' ').map((w) => w[0]).join('').slice(0, 2)}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={styles.name}>
                      {r.direction === 'recue' ? 'De ' : 'Voyageur : '}
                      {r.counterpart_name}
                      {r.counterpart_verified ? <Text style={{ color: colors.success }}> ✓</Text> : null}
                    </Text>
                    <TrustLine rating={r.counterpart_rating} reviews={r.counterpart_reviews} deliveries={r.counterpart_deliveries} />
                  </View>
                  <Text style={styles.seeCard}>Fiche ›</Text>
                </PressableScale>

                <Text style={styles.desc} numberOfLines={3}>
                  {`«\u00A0${r.description}\u00A0»`}
                </Text>
                <RequestDetails r={r} />

                <StatusTimeline req={r} />
                {next ? <Text style={styles.next}>→ {next}</Text> : null}

                {r.direction === 'recue' && r.status === 'en_attente' ? (
                  <View style={{ flexDirection: 'row', gap: space.sm }}>
                    <Button title="Refuser" variant="secondary" style={{ flex: 1 }} onPress={() => respond(r, false)} disabled={busyId === r.id} />
                    <Button title="Accepter" style={{ flex: 1 }} onPress={() => respond(r, true)} loading={busyId === r.id} />
                  </View>
                ) : null}

                {open ? (
                  <Button
                    title={r.status === 'livree' ? (r.my_review_rating ? 'Voir la conversation' : 'Laisser un avis') : 'Ouvrir la conversation'}
                    variant={r.status === 'livree' && r.my_review_rating ? 'secondary' : 'primary'}
                    onPress={() => router.push({ pathname: '/conversation/[requestId]', params: { requestId: r.id } })}
                  />
                ) : null}

                {r.direction === 'envoyee' && (r.status === 'en_attente' || r.status === 'acceptee') ? (
                  <Text accessibilityRole="button" onPress={() => cancel(r)} style={styles.cancel}>
                    Annuler ma demande
                  </Text>
                ) : null}
              </Card>
            </Animated.View>
          );
        })
      )}
    </HeroPage>
  );
}

const styles = StyleSheet.create({
  seeCard: { fontSize: 13, fontWeight: '800', color: colors.primary, paddingVertical: space.sm },

  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  route: { fontSize: 18, fontWeight: '900', color: colors.text, letterSpacing: -0.3 },
  sub: { fontSize: 13, color: colors.textMuted, fontWeight: '600', marginTop: 2 },
  unread: { backgroundColor: colors.accentSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  unreadText: { color: colors.accent, fontWeight: '900', fontSize: 13 },
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  mono: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  monoText: { fontSize: 13, fontWeight: '900', color: colors.primary },
  name: { fontSize: 14, fontWeight: '700', color: colors.text },
  desc: { fontSize: 14, color: colors.text, fontStyle: 'italic', backgroundColor: colors.background, borderRadius: radius.md, padding: space.sm },
  next: { fontSize: 13, fontWeight: '800', color: colors.primary },
  cancel: { color: colors.danger, fontWeight: '600', textAlign: 'center', paddingVertical: space.xs },
});
