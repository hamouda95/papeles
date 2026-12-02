// Onglet Messages : toutes les conversations, la plus récente en haut,
// avec l'aperçu du dernier message et le nombre de messages non lus.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Appear, PressableScale, Skeleton } from '@/components/motion';
import { HeroPage } from '@/components/page-hero';
import { Card, Empty, ErrorText } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useNotifications } from '@/lib/notifications';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow } from '@/lib/types';
import { ModeIcon } from '@/components/icons';

const CHAT_STATUSES = ['acceptee', 'remise', 'livree', 'annulee'];

function when(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const days = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (days < 1) return 'Hier';
  if (days < 7) return d.toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

const STATE: Record<string, string> = {
  acceptee: 'En cours',
  remise: 'Document en route',
  livree: 'Livré ✓',
  annulee: 'Fermée',
};

export default function Messages() {
  const [rows, setRows] = useState<MyRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { version } = useNotifications();

  const load = useCallback(async () => {
    setError(null);
    const { data, error } = await supabase.from('my_requests').select('*').in('status', CHAT_STATUSES);
    setLoading(false);
    if (error) return setError(error.message);
    const list = ((data ?? []) as MyRequestRow[])
      // Une demande annulée sans aucun message n'a rien à montrer
      .filter((r) => r.status !== 'annulee' || r.last_message_at)
      .sort((a, b) => {
        const ka = a.last_message_at ?? a.updated_at ?? a.created_at;
        const kb = b.last_message_at ?? b.updated_at ?? b.created_at;
        return ka < kb ? 1 : -1;
      });
    setRows(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load, version]),
  );

  const unreadTotal = rows.reduce((n, r) => n + (r.unread_count ?? 0), 0);

  return (
    <HeroPage
      title="Messages"
      subtitle={unreadTotal ? `${unreadTotal} non lu${unreadTotal > 1 ? 's' : ''}` : 'Vos échanges avec les voyageurs et expéditeurs'}
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}>
      <ErrorText message={error} />
      {loading ? (
        <Card style={{ padding: 0, gap: 0 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={[styles.row, i < 2 && styles.sep]}>
              <Skeleton height={48} width={48} style={{ borderRadius: 24 }} />
              <View style={{ flex: 1, gap: 8 }}>
                <Skeleton height={15} width="55%" />
                <Skeleton height={12} width="80%" />
              </View>
            </View>
          ))}
        </Card>
      ) : rows.length === 0 ? (
        <Card>
          <Empty title="Aucune conversation" hint="Une conversation s'ouvre dès qu'une demande est acceptée." />
        </Card>
      ) : (
        <Appear>
          <Card style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
            {rows.map((r, i) => (
              <ConversationRow key={r.id} r={r} last={i === rows.length - 1} />
            ))}
          </Card>
        </Appear>
      )}
    </HeroPage>
  );
}

function ConversationRow({ r, last }: { r: MyRequestRow; last: boolean }) {
  const unread = r.unread_count ?? 0;
  const initials = r.counterpart_name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const closed = r.status === 'livree' || r.status === 'annulee';
  return (
    <PressableScale
      onPress={() => router.push({ pathname: '/conversation/[requestId]', params: { requestId: r.id } })}
      scaleTo={0.985}
      accessibilityRole="button"
      accessibilityLabel={`Conversation avec ${r.counterpart_name}${unread ? `, ${unread} non lu${unread > 1 ? 's' : ''}` : ''}`}
      style={[styles.row, !last && styles.sep]}>
      <View style={[styles.avatar, closed && { backgroundColor: colors.background }]}>
        <Text style={[styles.avatarText, closed && { color: colors.textMuted }]}>{initials}</Text>
        <View style={styles.mode}>
          <ModeIcon mode={r.mode} size={12} color={colors.primary} />
        </View>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
          <Text style={[styles.name, unread > 0 && { fontWeight: '900' }]} numberOfLines={1}>
            {r.counterpart_name}
            {r.counterpart_verified ? <Text style={{ color: colors.success }}> ✓</Text> : null}
          </Text>
          <Text style={[styles.time, unread > 0 && { color: colors.accent, fontWeight: '800' }]}>{when(r.last_message_at ?? r.updated_at)}</Text>
        </View>
        <Text style={styles.route} numberOfLines={1}>
          {r.direction === 'recue' ? 'Vous portez' : 'Vous envoyez'} · {r.from_city} → {r.to_city} · {STATE[r.status]}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text style={[styles.preview, unread > 0 && { color: colors.text, fontWeight: '700' }]} numberOfLines={1}>
            {r.last_message ?? 'Fixez le rendez-vous dans la conversation'}
          </Text>
          {unread > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md },
  sep: { borderBottomWidth: 1, borderBottomColor: colors.border },
  avatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 16, fontWeight: '900', color: colors.primary },
  mode: { position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  name: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.text },
  time: { fontSize: 12, color: colors.textMuted },
  route: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  preview: { flex: 1, fontSize: 14, color: colors.textMuted },
  badge: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '900' },
});
