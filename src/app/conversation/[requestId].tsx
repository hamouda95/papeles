import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ATTACHMENTS_BUCKET,
  AudioBubble,
  DeletedAttachment,
  formatDuration,
  PdfBubble,
} from '@/components/attachment-bubbles';
import { formatMeeting, MeetingCard } from '@/components/meeting-card';
import { anim, PressableScale } from '@/components/motion';
import { ReviewCard } from '@/components/review-card';
import { SafetyMenu, SafetyMenuButton } from '@/components/safety-menu';
import { MemberSheet } from '@/components/member-sheet';
import { MemberCard } from '@/components/trust';
import { RequestDetails } from '@/components/request-details';
import { CodeSheet } from '@/components/code-sheet';
import { HandoverCodes } from '@/components/handover-codes';
import { MessagePhoto } from '@/components/message-photo';
import { Badge, Button, Card, ErrorText, Input, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { confirmAction } from '@/lib/confirm';
import { useNotifications } from '@/lib/notifications';
import { formatDate } from '@/lib/places';
import { supabase } from '@/lib/supabase';
import type { Message, MyRequestRow } from '@/lib/types';
import { useGutter } from '@/lib/layout';
import { ModeIcon } from '@/components/icons';
import { Camera, Mic, Paperclip, ShieldCheck, type LucideIcon } from '@/components/lucide';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_VOICE_MS = 120_000;

export default function Conversation() {
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  const { session } = useAuth();
  const myId = session!.user.id;

  const [req, setReq] = useState<MyRequestRow | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [memberOpen, setMemberOpen] = useState(false);
  const listRef = useRef<FlatList<Message>>(null);
  const { version, markRequestRead, setActiveRequest } = useNotifications();

  // Tant que la conversation est ouverte, ses nouvelles notifications n'affichent pas de bannière
  useEffect(() => {
    setActiveRequest(requestId);
    return () => setActiveRequest(null);
  }, [requestId, setActiveRequest]);

  // Les notifications de cette conversation sont lues dès qu'on l'a sous les yeux
  useEffect(() => {
    markRequestRead(requestId);
  }, [requestId, version, markRequestRead]);


  const isTraveler = req?.direction === 'recue';
  const { height } = useWindowDimensions();
  const gutter = useGutter();
  // En-tête déplié au départ seulement s'il n'y a encore aucun message
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  useEffect(() => {
    if (expanded === null && req && messagesLoaded) {
      // Déplié d'office quand une action m'attend
      const actionForMe =
        (req.status === 'acceptee' && !!req.meeting_place && !req.meeting_confirmed && !req.meeting_proposed_by_me) ||
        (req.status === 'remise' && req.direction === 'envoyee');
      // Sinon replié : les messages gardent la place (rendez-vous à fixer sans message → déplié)
      const nothingYet = req.status === 'acceptee' && !req.meeting_place && messages.length === 0;
      setExpanded(actionForMe || nothingYet);
    }
  }, [expanded, req, messagesLoaded, messages.length]);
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
        setMessagesLoaded(true);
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
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'messages', filter: `request_id=eq.${requestId}` },
        (payload) => {
          // ex. pièce jointe supprimée après la livraison
          const msg = payload.new as Message;
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [requestId, loadRequest]);

  async function insertMessage(fields: Partial<Message>) {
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

  async function uploadAttachment(uri: string, extension: string, contentType: string) {
    const path = `${requestId}/${Date.now()}.${extension}`;
    const bytes = await (await fetch(uri)).arrayBuffer();
    const { error } = await supabase.storage.from(ATTACHMENTS_BUCKET).upload(path, bytes, { contentType, upsert: false });
    if (error) throw error;
    return { path, size: bytes.byteLength };
  }

  // 📎 Envoi d'un PDF (10 Mo max)
  async function sendPdf() {
    setError(null);
    const result = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (result.canceled) return;
    const file = result.assets[0];
    if (file.size && file.size > MAX_FILE_BYTES) {
      setError('Ce PDF dépasse 10 Mo.');
      return;
    }
    setSending(true);
    try {
      const { path, size } = await uploadAttachment(file.uri, 'pdf', 'application/pdf');
      await insertMessage({
        attachment_path: path,
        attachment_type: 'pdf',
        attachment_name: (file.name || 'document.pdf').slice(0, 120),
        attachment_size: size,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  // 🎤 Message vocal (2 min max)
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const recordingSeconds = (recorderState.durationMillis ?? 0) / 1000;

  async function startRecording() {
    setError(null);
    const perm = await requestRecordingPermissionsAsync();
    if (!perm.granted) {
      setError('Autorisez le micro dans les réglages pour envoyer un message vocal.');
      return;
    }
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
  }

  async function stopRecording(send: boolean) {
    const duration = recorderState.durationMillis ?? 0;
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
    const uri = recorder.uri;
    if (!send || !uri) return;
    if (duration < 800) {
      setError('Message trop court : maintenez l’enregistrement au moins une seconde.');
      return;
    }
    setSending(true);
    try {
      const isWeb = Platform.OS === 'web';
      const { path, size } = await uploadAttachment(uri, isWeb ? 'webm' : 'm4a', isWeb ? 'audio/webm' : 'audio/mp4');
      await insertMessage({
        attachment_path: path,
        attachment_type: 'audio',
        attachment_name: 'Message vocal',
        attachment_size: size,
        attachment_duration_ms: Math.min(duration, MAX_VOICE_MS),
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  // Arrêt automatique à 2 minutes
  useEffect(() => {
    if (recorderState.isRecording && (recorderState.durationMillis ?? 0) >= MAX_VOICE_MS) stopRecording(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorderState.durationMillis, recorderState.isRecording]);

  const [codeSheet, setCodeSheet] = useState<'remise' | 'livraison' | null>(null);

  async function submitCode(code: string) {
    const rpc = codeSheet === 'remise' ? 'mark_handed_over' : 'deliver_with_code';
    const { data, error } = await supabase.rpc(rpc, { p_request_id: requestId, p_code: code });
    if (error) return error.message;
    if (data) return data as string;
    loadRequest();
    return null;
  }

  function confirm(title: string, message: string, rpc: 'mark_delivered') {
    confirmAction(
      title,
      message,
      async () => {
        const { error } = await supabase.rpc(rpc, { p_request_id: requestId });
        if (error) setError(error.message);
        else loadRequest();
      },
      'Oui, il est arrivé',
      { tone: 'primary' },
    );
  }

  const canWrite = req && ['acceptee', 'remise'].includes(req.status) && !req.counterpart_blocked;
  const meetingLabel = req?.meeting_place
    ? `${req.meeting_place}${req.meeting_at ? ` · ${formatMeeting(req.meeting_at)}` : ''}`
    : 'Rendez-vous à fixer';
  const ended = req && ['annulee', 'refusee', 'remise', 'livree'].includes(req.status);
  const statusBadge: Record<string, { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
    annulee: { label: req?.trip_status === 'annule' ? 'Trajet annulé' : 'Annulée', tone: 'danger' },
    refusee: { label: 'Refusée', tone: 'danger' },
    remise: { label: 'En route', tone: 'neutral' },
    livree: { label: 'Livré ✓', tone: 'success' },
  };
  const meetingTone = ended ? statusBadge[req!.status].tone : req?.meeting_confirmed ? 'success' : 'warning';
  const meetingState = ended
    ? statusBadge[req!.status].label
    : req?.meeting_place
      ? req.meeting_confirmed
        ? 'Confirmé'
        : req.meeting_proposed_by_me
          ? 'En attente'
          : 'À confirmer'
      : 'À fixer';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['bottom', 'left', 'right']}>
      <Stack.Screen
        options={{
          title: req?.counterpart_name ?? 'Conversation',
          headerRight: () => (req ? <SafetyMenuButton onPress={() => setMenu(true)} /> : null),
        }}
      />
      {req ? <SafetyMenu req={req} visible={menu} onClose={() => setMenu(false)} onChanged={loadRequest} /> : null}
      {memberOpen ? <MemberSheet requestId={requestId} visible onClose={() => setMemberOpen(false)} /> : null}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}>
        {req ? (
          // En-tête compact (toujours visible) ; touchez-le pour déplier le détail et les actions
          <Animated.View layout={anim.layout()} style={{ paddingHorizontal: gutter, paddingTop: space.sm }}>
            <Card style={{ padding: space.md, gap: space.xs }}>
              <PressableScale
                onPress={() => setExpanded((v) => !v)}
                scaleTo={0.99}
                hapticKind="select"
                accessibilityRole="button"
                accessibilityLabel={expanded ? 'Réduire les détails' : 'Afficher les détails et les actions'}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <ModeIcon mode={req.mode} size={16} color={colors.primary} />
                      <Text style={{ fontWeight: '800', color: colors.text, fontSize: 15, flexShrink: 1 }} numberOfLines={1}>
                        {req.from_city} → {req.to_city} · {formatDate(req.travel_date)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.textMuted, fontSize: 13 }} numberOfLines={2}>
                      {isTraveler
                        ? `À remettre à ${req.recipient_name ?? 'la personne indiquée par l’expéditeur'}${req.final_city && req.final_city !== req.to_city ? ` (${req.final_city})` : ''}`
                        : 'Vous envoyez ce document'}{' '}
                      · {meetingLabel}
                    </Text>
                  </View>
                  <Badge label={meetingState} tone={meetingTone} />
                  <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '800' }}>{expanded ? '▴' : '▾'}</Text>
                </View>
              </PressableScale>
              {expanded ? (
                <Animated.View entering={anim.in()}>
                  <ScrollView style={{ maxHeight: height * 0.45 }} contentContainerStyle={{ gap: space.sm, paddingTop: space.sm }} nestedScrollEnabled>
                    <PressableScale
                      onPress={() => setMemberOpen(true)}
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`Voir la fiche de ${req.counterpart_name}`}>
                      <MemberCard
                        role={isTraveler ? 'Expéditeur · voir la fiche ›' : 'Voyageur · voir la fiche ›'}
                        name={req.counterpart_name}
                        verified={req.counterpart_verified}
                        rating={req.counterpart_rating}
                        reviews={req.counterpart_reviews}
                        deliveries={req.counterpart_deliveries}
                        since={req.counterpart_since}
                      />
                    </PressableScale>
                    {!req.meeting_confirmed && !['remise', 'livree'].includes(req.status) ? (
                      <Muted>Vous ne voyez que les initiales : les prénoms apparaissent une fois le rendez-vous confirmé.</Muted>
                    ) : null}
                    {req.counterpart_blocked ? <Badge label="Vous avez bloqué cette personne" tone="danger" /> : null}
                    <Muted>
                      {req.description} · {req.pages} page{req.pages > 1 ? 's' : ''}
                    </Muted>
                    <RequestDetails r={req} />
                    {!isTraveler && ['acceptee', 'remise'].includes(req.status) ? (
                      <HandoverCodes requestId={requestId} status={req.status} recipient={req.recipient_name ?? null} />
                    ) : null}
                    <MeetingCard req={req} onChange={loadRequest} />
                    <ProblemLink requestId={requestId} />
                    <StatusAction
                      req={req}
                      isTraveler={isTraveler}
                      hasMyPhoto={hasMyPhoto}
                      onPhoto={sendPhoto}
                      onHandedOver={() => setCodeSheet('remise')}
                      onDeliverWithCode={() => setCodeSheet('livraison')}
                      onDelivered={() =>
                        confirm('Le document est arrivé ?', 'Le destinataire a bien reçu le document.', 'mark_delivered')
                      }
                    />
                  </ScrollView>
                </Animated.View>
              ) : null}
            </Card>
          </Animated.View>
        ) : null}

        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: space.lg, paddingHorizontal: gutter, gap: space.sm }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          onLayout={() => listRef.current?.scrollToEnd({ animated: false })}
          // Lecteur d'écran : les nouveaux messages sont annoncés
          accessibilityLiveRegion="polite"
          aria-live="polite"
          // Rappel anti-arnaque, en tête de conversation, tant que l'échange est en cours
          ListHeaderComponent={
            canWrite ? (
              <View style={{ flexDirection: 'row', gap: space.sm, padding: space.sm, borderRadius: radius.md, backgroundColor: colors.primarySoft, marginBottom: space.xs }}>
                <ShieldCheck size={18} color={colors.primary} aria-hidden style={{ marginTop: 1 }} />
                <Text style={{ flex: 1, color: colors.primary, fontSize: 13, lineHeight: 18 }}>
                  Papeles est gratuit : personne ne doit vous demander d’argent, ni de « frais de douane ». Restez dans
                  l’app jusqu’au rendez-vous et méfiez-vous des liens envoyés par message.
                </Text>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <Muted style={{ textAlign: 'center', marginTop: space.xl }}>
              {req?.status === 'annulee'
                ? req.trip_status === 'annule'
                  ? 'Le voyageur a annulé son trajet. Cherchez un autre voyageur dans Rechercher.'
                  : 'Cette demande a été annulée.'
                : "Fixez le rendez-vous dans l'encadré ci-dessus, dans un lieu public. Ne partagez pas votre adresse personnelle."}
            </Muted>
          }
          renderItem={({ item }) => (
            <Animated.View entering={anim.in()}>
              <Bubble message={item} mine={item.author_id === myId} who={req?.counterpart_name ?? 'Votre interlocuteur'} />
            </Animated.View>
          )}
        />

        <ErrorText message={error} />

        {canWrite && recorderState.isRecording ? (
          // Barre d'enregistrement vocal
          <View
            style={{
              flexDirection: 'row',
              gap: space.sm,
              padding: space.md,
              borderTopWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              alignItems: 'center',
            }}>
            <Text style={{ color: colors.danger, fontSize: 18 }}>●</Text>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.text }}>
              {formatDuration(recordingSeconds)} <Text style={{ color: colors.textMuted, fontWeight: '400' }}>/ 2:00</Text>
            </Text>
            <Button title="Annuler" variant="secondary" onPress={() => stopRecording(false)} style={{ minHeight: 44 }} />
            <Button title="Envoyer" onPress={() => stopRecording(true)} style={{ minHeight: 44 }} />
          </View>
        ) : canWrite ? (
          <View
            style={{
              flexDirection: 'row',
              gap: space.xs,
              padding: space.md,
              borderTopWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
              alignItems: 'flex-end',
            }}>
            <IconButton label="Joindre un PDF" Icon={Paperclip} onPress={sendPdf} disabled={sending} />
            <IconButton label="Envoyer une photo" Icon={Camera} onPress={sendPhoto} disabled={sending} />
            <Input
              value={text}
              onChangeText={setText}
              placeholder={req?.meeting_confirmed ? "Votre message" : "Votre message (numéros masqués avant le RDV)"}
              multiline
              maxLength={1000}
              accessibilityLabel="Votre message"
              // Web : Entrée envoie, Maj + Entrée va à la ligne
              onKeyPress={(e) => {
                const ev = e.nativeEvent as { key: string; shiftKey?: boolean };
                if (Platform.OS === 'web' && ev.key === 'Enter' && !ev.shiftKey && text.trim()) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  sendText();
                }
              }}
              style={{ flex: 1, minHeight: 44, maxHeight: 120, paddingVertical: 10, textAlignVertical: 'center' }}
            />
            {text.trim() ? (
              <Button title="Envoyer" onPress={sendText} loading={sending} style={{ minHeight: 44 }} />
            ) : (
              <IconButton label="Enregistrer un message vocal" Icon={Mic} onPress={startRecording} disabled={sending} filled />
            )}
          </View>
        ) : (
          <View style={{ padding: space.md, gap: 4 }}>
            {req ? <ReviewCard req={req} onDone={loadRequest} /> : null}
            <Muted style={{ textAlign: 'center' }}>
              {req?.status === 'livree'
                ? 'Document arrivé : la conversation est terminée. Les photos et fichiers ont été supprimés.'
                : req?.status === 'annulee'
                  ? 'Demande annulée : la conversation est fermée.'
                  : 'Cette conversation est terminée.'}
            </Muted>
            <ProblemLink requestId={requestId} />
          </View>
        )}
      </KeyboardAvoidingView>
      <CodeSheet
        visible={!!codeSheet}
        title={codeSheet === 'remise' ? 'Code de remise' : 'Code du destinataire'}
        hint={
          codeSheet === 'remise'
            ? 'Saisissez le code à 6 chiffres que vous donne l’expéditeur, une fois l’enveloppe vérifiée et photographiée.'
            : `Saisissez le code à 6 chiffres que vous donne ${req?.recipient_name ?? 'le destinataire'} quand vous lui remettez l’enveloppe.`
        }
        confirmLabel={codeSheet === 'remise' ? 'Valider la remise' : 'Valider la livraison'}
        onClose={() => setCodeSheet(null)}
        onSubmit={submitCode}
      />
    </SafeAreaView>
  );
}

// « Un problème ? » : e-mail pré-rempli à l'équipe avec la référence de la demande
function ProblemLink({ requestId }: { requestId: string }) {
  const subject = encodeURIComponent('Un problème avec ma demande Papeles');
  const body = encodeURIComponent(`Référence : ${requestId}\n\nDécrivez ce qui se passe :\n`);
  return (
    <Text
      accessibilityRole="link"
      onPress={() => Linking.openURL(`mailto:contact.papeles@gmail.com?subject=${subject}&body=${body}`)}
      style={{ color: colors.textMuted, textAlign: 'center', textDecorationLine: 'underline', paddingVertical: space.xs }}>
      Un problème ? Écrivez-nous
    </Text>
  );
}

function StatusAction(props: {
  req: MyRequestRow;
  isTraveler: boolean;
  hasMyPhoto: boolean;
  onPhoto: () => void;
  onHandedOver: () => void;
  onDeliverWithCode: () => void;
  onDelivered: () => void;
}) {
  const { req, isTraveler, hasMyPhoto } = props;

  if (req.status === 'acceptee' && isTraveler && !req.meeting_confirmed) {
    return <Muted>Une fois le rendez-vous confirmé, vous photographierez ici le contenu de l'enveloppe au moment de la remise.</Muted>;
  }
  if (req.status === 'acceptee' && isTraveler) {
    return hasMyPhoto ? (
      <View style={{ gap: space.sm }}>
        <Muted>Demandez à l’expéditeur son code de remise à 6 chiffres : il prouve que vous avez bien reçu l’enveloppe de sa main.</Muted>
        <Button title="Saisir le code de remise" onPress={props.onHandedOver} />
      </View>
    ) : (
      <View style={{ gap: space.sm }}>
        <Muted>Au moment de la remise : vérifiez l'enveloppe ouverte, puis photographiez son contenu.</Muted>
        <Button title="Photographier le contenu" variant="secondary" onPress={props.onPhoto} />
      </View>
    );
  }
  if (req.status === 'acceptee') return <Badge label="En attente de la remise" tone="warning" />;
  if (req.status === 'remise' && !isTraveler) {
    return <Button title="Le document est bien arrivé" onPress={props.onDelivered} />;
  }
  if (req.status === 'remise') {
    return (
      <View style={{ gap: space.sm }}>
        <Badge label="Document en route" />
        <Muted>
          À l’arrivée, remettez l’enveloppe à {req.recipient_name ?? 'la personne indiquée'} et demandez-lui son code de réception.
        </Muted>
        <Button title="Saisir le code du destinataire" onPress={props.onDeliverWithCode} />
      </View>
    );
  }
  if (req.status === 'livree') {
    return (
      <View style={{ gap: space.sm }}>
        <Badge label="Livré ✓" tone="success" />
        <Muted>Papeles est gratuit et bénévole. Un petit don aide à le faire vivre.</Muted>
        <Button title="Soutenir Papeles" variant="secondary" onPress={() => router.push('/soutenir')} />
      </View>
    );
  }
  return null;
}

function Bubble({ message, mine, who }: { message: Message; mine: boolean; who: string }) {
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
      {!message.photo_path && message.photo_deleted_at ? (
        <Text style={{ color: mine ? '#D7ECE9' : colors.textMuted, fontStyle: 'italic', paddingHorizontal: space.xs }}>
          Photo supprimée après la livraison
        </Text>
      ) : null}
      {message.attachment_type && message.attachment_deleted_at ? <DeletedAttachment message={message} mine={mine} /> : null}
      {message.attachment_type === 'pdf' && !message.attachment_deleted_at ? <PdfBubble message={message} mine={mine} /> : null}
      {message.attachment_type === 'audio' && !message.attachment_deleted_at ? <AudioBubble message={message} mine={mine} /> : null}
      {message.body ? (
        <Text
          style={{ color: mine ? '#fff' : colors.text, fontSize: 16, paddingHorizontal: space.xs }}
          accessibilityLabel={`${mine ? 'Vous' : who} : ${message.body}, à ${time}`}>
          {message.body}
        </Text>
      ) : null}
      <Text
        style={{ color: mine ? '#D7ECE9' : colors.textMuted, fontSize: 11, alignSelf: 'flex-end', paddingHorizontal: space.xs }}
        importantForAccessibility={message.body ? 'no' : 'auto'}
        accessibilityElementsHidden={!!message.body}>
        {time}
      </Text>
    </View>
  );
}

function IconButton(props: { Icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean; filled?: boolean }) {
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      style={({ pressed }) => ({
        width: 46,
        height: 46,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: radius.md,
        backgroundColor: props.filled ? colors.primary : colors.primarySoft,
        opacity: pressed || props.disabled ? 0.6 : 1,
      })}>
      <props.Icon size={20} color={props.filled ? '#fff' : colors.primary} />
    </Pressable>
  );
}
