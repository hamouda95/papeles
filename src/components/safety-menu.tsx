// Menu « ⋯ » de la conversation : signaler, bloquer / débloquer, écrire à l'équipe.
import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/filter-sheet';
import { haptic, PressableScale } from '@/components/motion';
import { Button, ErrorText, Input, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { confirmAction, toast } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import type { MyRequestRow } from '@/lib/types';
import { Ban, Flag, LockOpen, Mail, type LucideIcon } from '@/components/lucide';

const REASONS = [
  { key: 'comportement', label: 'Comportement déplacé' },
  { key: 'contenu_suspect', label: 'Contenu ou objet suspect' },
  { key: 'faux_profil', label: 'Faux profil' },
  { key: 'spam', label: 'Spam ou démarchage' },
  { key: 'document_perdu', label: 'Document perdu ou non livré' },
  { key: 'autre', label: 'Autre chose' },
] as const;

export function SafetyMenuButton({ onPress }: { onPress: () => void }) {
  return (
    <PressableScale onPress={onPress} hapticKind="select" accessibilityRole="button" accessibilityLabel="Plus d'options" style={styles.dots}>
      <Text style={styles.dotsText}>⋯</Text>
    </PressableScale>
  );
}

export function SafetyMenu({
  req,
  visible,
  onClose,
  onChanged,
}: {
  req: MyRequestRow;
  visible: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [mode, setMode] = useState<'menu' | 'report'>('menu');
  const [reason, setReason] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    onClose();
    setTimeout(() => {
      setMode('menu');
      setReason(null);
      setDetails('');
      setError(null);
    }, 250);
  }

  async function sendReport() {
    if (!reason) return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.rpc('report_user', { p_request_id: req.id, p_reason: reason, p_details: details.trim() || null });
    setBusy(false);
    if (error) return setError(error.message);
    close();
    toast("Merci, l'équipe va examiner le signalement");
  }

  function block() {
    close();
    confirmAction(
      `Bloquer ${req.counterpart_name} ?`,
      'Vos demandes en cours avec cette personne seront annulées sans la prévenir. Vous ne verrez plus ses trajets et elle ne verra plus les vôtres.',
      async () => {
        const { error } = await supabase.rpc('block_user', { p_request_id: req.id });
        if (error) return toast(error.message);
        toast('Personne bloquée');
        onChanged();
      },
      'Bloquer',
    );
  }

  async function unblock() {
    close();
    const { error } = await supabase.rpc('unblock_user', { p_request_id: req.id });
    if (!error) {
      toast('Personne débloquée');
      onChanged();
    }
  }

  const mail = () => {
    const subject = encodeURIComponent('Un problème avec ma demande Papeles');
    const body = encodeURIComponent(`Référence : ${req.id}\n\nDécrivez ce qui se passe :\n`);
    Linking.openURL(`mailto:contact.papeles@gmail.com?subject=${subject}&body=${body}`);
  };

  return (
    <BottomSheet visible={visible} title={mode === 'menu' ? req.counterpart_name : 'Que se passe-t-il ?'} onClose={close}>
      {mode === 'menu' ? (
        <View style={{ gap: space.xs }}>
          <Row icon={Flag} label="Signaler" hint="L'équipe examine chaque signalement" onPress={() => setMode('report')} />
          {req.counterpart_blocked ? (
            <Row icon={LockOpen} label="Débloquer" onPress={unblock} />
          ) : (
            <Row icon={Ban} label="Bloquer" hint="Ne plus voir ses trajets ni recevoir ses demandes" danger onPress={block} />
          )}
          <Row icon={Mail} label="Écrire à l'équipe Papeles" onPress={mail} />
        </View>
      ) : (
        <View style={{ gap: space.sm }}>
          <View style={{ gap: space.xs }}>
            {REASONS.map((r) => (
              <PressableScale
                key={r.key}
                onPress={() => setReason(r.key)}
                hapticKind="select"
                scaleTo={0.98}
                accessibilityRole="radio"
                accessibilityState={{ selected: reason === r.key }}
                style={[styles.reason, reason === r.key && styles.reasonOn]}>
                <Text style={[styles.reasonText, reason === r.key && { color: colors.primary }]}>{r.label}</Text>
                <Text style={{ color: colors.primary, fontWeight: '900' }}>{reason === r.key ? '●' : ''}</Text>
              </PressableScale>
            ))}
          </View>
          <Input value={details} onChangeText={setDetails} placeholder="Détails (facultatif)" multiline maxLength={1000} style={{ minHeight: 70 }} />
          <Muted>La personne n'est pas prévenue de votre signalement.</Muted>
          <ErrorText message={error} />
          <Button title="Envoyer le signalement" onPress={sendReport} disabled={!reason} loading={busy} />
        </View>
      )}
    </BottomSheet>
  );
}

function Row({ icon: Icon, label, hint, danger, onPress }: { icon: LucideIcon; label: string; hint?: string; danger?: boolean; onPress: () => void }) {
  return (
    <PressableScale
      onPress={() => {
        haptic('select');
        onPress();
      }}
      scaleTo={0.98}
      accessibilityRole="button"
      style={styles.row}>
      <Icon size={20} color={danger ? colors.danger : colors.text} strokeWidth={2} aria-hidden />
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowLabel, danger && { color: colors.danger }]}>{label}</Text>
        {hint ? <Text style={styles.rowHint}>{hint}</Text> : null}
      </View>
      <Text style={{ color: colors.textMuted, fontSize: 18 }}>›</Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  dots: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  dotsText: { fontSize: 24, fontWeight: '900', color: colors.text, lineHeight: 26 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.sm, borderRadius: radius.md },
  rowLabel: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowHint: { fontSize: 13, color: colors.textMuted },
  reason: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  reasonOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  reasonText: { fontSize: 15, fontWeight: '700', color: colors.text },
});
