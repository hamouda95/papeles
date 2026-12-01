import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MeetingCard } from '@/components/meeting-card';
import { MessagePhoto } from '@/components/message-photo';
import { Badge, Button, Card, ErrorText, Input, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { useNotifications } from '@/lib/notifications';
import { formatDate, modeEmoji } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { Message, MyRequestRow } from '@/lib/types';

export default function Conversation() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { session } = useAuth();
  const myId = session!.user.id;

  const [req, setReq] = useState<MyRequestRow | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<Message>>(null);
  const { version, markRequestRead } = useNotifications();

  // Les notifications de cette conversation sont lues dès qu'on l'a sous les yeux
  useEffect(() => {
    markRequestRead(requestId);
  }, [requestId, version, markRequestRead]);


  const isTraveler = req?.direction === 'recue';
  const hasMyPhoto = messages.some((m) => m.author_id === myId && m.photo_path);

  const loadRequest = useCallback(async () => {
    const { data } = await supabase.from('my_requests').select('*').eq('id', requestId).single();
    setReq((data as MyRequestRow) ?? null);
  }, [requestId]);

  // Chaque notification (statut, rendez-vous, remise…) recharge l'en-tête de la demande
  useEffect(() => {
    if (version > 0) loadRequest();
  }, [version, loadRequest]);

  useEffect(() => {
    loadRequest();
    supabase
      .from('messages')
      .select('*')
      .eq('request_id', requestId)
      .order('created_at')
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setMessages((data ?? []) as Message[]);
      });

    // Nouveaux messages en temps réel
    const channel = supabase
      .channel(`conversation-${requestId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `request_id=eq.${requestId}` },
        (payload) => {
          const msg = payload.new as Message;
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
          if (msg.is_system) loadRequest();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [requestId, loadRequest]);

  async function insertMessage(fields: { body?: string; photo_path?: string }) {
    const { data, error } = await supabase
      .from('messages')
      .insert({ request_id: requestId, author_id: myId, ...fields })
      .select()
      .single();
    if (error) throw error;
    setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data as Message]));
  }

  async function sendText() {
    const body = text.trim();
    if (!body) return;
    setSending(true);
    setError(null);
    try {
      await insertMessage({ body });
      setText('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function sendPhoto() {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError("Autorisez l'appareil photo dans les réglages pour photographier le contenu.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 0.6 });
    if (result.canceled) return;

    setSending(true);
    try {
      const asset = result.assets[0];
      const path = `${requestId}/${Date.now()}.jpg`;
      const bytes = await (await fetch(asset.uri)).arrayBuffer();
      const { error: upErr } = await supabase.storage
        .from('remises')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
      if (upErr) throw upErr;
      await insertMessage({ photo_path: path });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  function confirm(title: string, message: string, rpc: 'mark_handed_over' | 'mark_delivered') {
    confirmAction(title, message, async () => {
      const { error } = await supabase.rpc(rpc, { p_request_id: requestId });
      if (error) setError(error.message);
      else loadRequest();
    });
  }

  const canWrite = req && ['acceptee', 'remise'].includes(req.status);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom', 'left', 'right']}>
      <Stack.Screen options={{ title: req?.counterpart_name ?? 'Conversation' }} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
        {req ? (
          <ScrollView style={{ maxHeight: 440, flexGrow: 0 }} contentContainerStyle={{ padding: space.lg, paddingBottom: 0 }}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>
                  {modeEmoji(req.mode)} {req.from_city} → {req.to_city} · {formatDate(req.travel_date)}
                </Text>
              </View>
              <Muted>
                {req.description} · {req.pages} page{req.pages > 1 ? 's' : ''}
              </Muted>
              <MeetingCard req={req} onChange={loadRequest} />
              <StatusAction
                req={req}
                isTraveler={isTraveler}
                hasMyPhoto={hasMyPhoto}
                onPhoto={sendPhoto}
                onHandedOver={() =>
                  confirm(
                    'Vous avez le document ?',
                    "Confirmez seulement si vous avez vérifié l'enveloppe ouverte et que son contenu correspond à la photo.",
                    'mark_handed_over',
                  )
                }
                onDelivered={() =>
                  confirm('Le document est arrivé ?', 'Le destinataire a bien reçu le document.', 'mark_delivered')
                }
              />
            </Card>
          </ScrollView>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: space.lg, gap: space.sm }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <Muted style={{ textAlign: 'center', marginTop: space.xl }}>
              Fixez le rendez-vous avec le bouton 📍 ci-dessus, dans un lieu public. Ne partagez pas votre adresse personnelle.
            </Muted>
          }
          renderItem={({ item }) => <Bubble message={item} mine={item.author_id === myId} />}
        />

        <ErrorText message={error} />

        {canWrite ? (
          <View
            style={{
              flexDirection: 'row',
              gap: space.sm,
              padding: space.md,
              borderTopWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              alignItems: 'flex-end',
            }}>
            <Pressable
              onPress={sendPhoto}
              disabled={sending}
              accessibilityLabel="Envoyer une photo"
              style={{ padding: 12, borderRadius: radius.md, backgroundColor: colors.primarySoft }}>
              <Text style={{ fontSize: 18 }}>📷</Text>
            </Pressable>
            <Input
              value={text}
              onChangeText={setText}
              placeholder="Votre message"
              multiline
              maxLength={1000}
              style={{ flex: 1, maxHeight: 120, paddingVertical: 10 }}
            />
            <Button title="Envoyer" onPress={sendText} loading={sending} disabled={!text.trim()} style={{ minHeight: 44 }} />
          </View>
        ) : (
          <Muted style={{ textAlign: 'center', padding: space.md }}>Cette conversation est terminée.</Muted>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function StatusAction(props: {
  req: MyRequestRow;
  isTraveler: boolean;
  hasMyPhoto: boolean;
  onPhoto: () => void;
  onHandedOver: () => void;
  onDelivered: () => void;
}) {
  const { req, isTraveler, hasMyPhoto } = props;

  if (req.status === 'acceptee' && isTraveler) {
    return hasMyPhoto ? (
      <Button title="J'ai récupéré le document" onPress={props.onHandedOver} />
    ) : (
      <View style={{ gap: space.sm }}>
        <Muted>Au moment de la remise : vérifiez l'enveloppe ouverte, puis photographiez son contenu.</Muted>
        <Button title="📷 Photographier le contenu" variant="secondary" onPress={props.onPhoto} />
      </View>
    );
  }
  if (req.status === 'acceptee') return <Badge label="En attente de la remise" tone="warning" />;
  if (req.status === 'remise' && !isTraveler) {
    return <Button title="Le document est bien arrivé" onPress={props.onDelivered} />;
  }
  if (req.status === 'remise') return <Badge label="Document en route" />;
  if (req.status === 'livree') {
    return (
      <View style={{ gap: space.sm }}>
        <Badge label="Livré ✓" tone="success" />
        <Muted>Papeles est gratuit et bénévole. Un petit don aide à le faire vivre.</Muted>
        <Button title="💚 Soutenir Papeles" variant="secondary" onPress={() => router.push('/soutenir')} />
      </View>
    );
  }
  return null;
}

function Bubble({ message, mine }: { message: Message; mine: boolean }) {
  if (message.is_system) {
    return <Muted style={{ textAlign: 'center', fontStyle: 'italic', marginVertical: space.xs }}>{message.body}</Muted>;
  }
  const time = new Date(message.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '80%',
        backgroundColor: mine ? colors.primary : colors.surface,
        borderWidth: mine ? 0 : 1,
        borderColor: colors.border,
        borderRadius: radius.lg,
        padding: space.sm,
        gap: space.xs,
      }}>
      {message.photo_path ? <MessagePhoto path={message.photo_path} /> : null}
      {message.body ? (
        <Text style={{ color: mine ? '#fff' : colors.text, fontSize: 16, paddingHorizontal: space.xs }}>{message.body}</Text>
      ) : null}
      <Text style={{ color: mine ? '#D7ECE9' : colors.textMuted, fontSize: 11, alignSelf: 'flex-end', paddingHorizontal: space.xs }}>
        {time}
      </Text>
    </View>
  );
}
