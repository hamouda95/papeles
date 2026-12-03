import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, View } from 'react-native';

import { colors, radius, space } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import type { Message } from '@/lib/types';
import { FileText } from '@/components/lucide';

export const ATTACHMENTS_BUCKET = 'pieces-jointes';

// URL signée (1 h) : le bucket est privé, seuls les participants peuvent l'obtenir
function useSignedUrl(path: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!path) return;
    supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(path, 3600)
      .then(({ data }) => alive && setUrl(data?.signedUrl ?? null));
    return () => {
      alive = false;
    };
  }, [path]);
  return url;
}

export const formatDuration = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

const formatSize = (bytes: number | null) =>
  !bytes ? '' : bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`;

export function DeletedAttachment({ message, mine }: { message: Message; mine: boolean }) {
  return (
    <Text style={{ color: mine ? '#D7ECE9' : colors.textMuted, fontStyle: 'italic', paddingHorizontal: space.xs }}>
      {message.attachment_type === 'audio' ? 'Message vocal' : message.attachment_name} — supprimé après la
      livraison
    </Text>
  );
}

export function PdfBubble({ message, mine }: { message: Message; mine: boolean }) {
  const url = useSignedUrl(message.attachment_path);
  const fg = mine ? '#fff' : colors.text;
  return (
    <Pressable
      onPress={() => url && Linking.openURL(url)}
      disabled={!url}
      accessibilityRole="link"
      accessibilityLabel={`Ouvrir ${message.attachment_name}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        padding: space.sm,
        borderRadius: radius.md,
        backgroundColor: mine ? 'rgba(255,255,255,0.15)' : colors.primarySoft,
        minWidth: 200,
      }}>
      <FileText size={26} color={fg} strokeWidth={1.8} aria-hidden />
      <View style={{ flex: 1 }}>
        <Text style={{ color: fg, fontWeight: '600' }} numberOfLines={1}>
          {message.attachment_name}
        </Text>
        <Text style={{ color: mine ? '#D7ECE9' : colors.textMuted, fontSize: 12 }}>
          PDF {formatSize(message.attachment_size)} · {url ? 'toucher pour ouvrir' : 'chargement…'}
        </Text>
      </View>
    </Pressable>
  );
}

export function AudioBubble({ message, mine }: { message: Message; mine: boolean }) {
  const url = useSignedUrl(message.attachment_path);
  const player = useAudioPlayer(url ? { uri: url } : null);
  const status = useAudioPlayerStatus(player);
  const total = status.duration || (message.attachment_duration_ms ?? 0) / 1000;
  const progress = total > 0 ? Math.min(1, status.currentTime / total) : 0;
  const fg = mine ? '#fff' : colors.primary;

  // À la fin de la lecture, on revient au début pour pouvoir réécouter
  useEffect(() => {
    if (status.didJustFinish) player.seekTo(0);
  }, [status.didJustFinish, player]);

  function toggle() {
    if (status.playing) player.pause();
    else player.play();
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 200, paddingHorizontal: space.xs }}>
      <Pressable
        onPress={toggle}
        disabled={!url}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause' : 'Écouter le message vocal'}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: mine ? 'rgba(255,255,255,0.2)' : colors.primarySoft,
        }}>
        {url ? (
          <Text style={{ color: fg, fontSize: 16, fontWeight: '700' }}>{status.playing ? '❚❚' : '▶'}</Text>
        ) : (
          <ActivityIndicator color={fg} />
        )}
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ height: 4, borderRadius: 2, backgroundColor: mine ? 'rgba(255,255,255,0.3)' : colors.border }}>
          <View style={{ height: 4, borderRadius: 2, width: `${progress * 100}%`, backgroundColor: fg }} />
        </View>
        <Text style={{ color: mine ? '#D7ECE9' : colors.textMuted, fontSize: 12 }}>
          {formatDuration(status.playing || status.currentTime > 0 ? status.currentTime : total)}
        </Text>
      </View>
    </View>
  );
}
