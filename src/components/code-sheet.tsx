// Saisie d'un code à 6 chiffres (remise au rendez-vous, livraison à l'arrivée)
import { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, ErrorText, Muted } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';

export function CodeSheet(props: {
  visible: boolean;
  title: string;
  hint: string;
  confirmLabel: string;
  onClose: () => void;
  // Renvoie null si le code est bon, sinon le message d'erreur
  onSubmit: (code: string) => Promise<string | null>;
}) {
  const insets = useSafeAreaInsets();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const digits = code.replace(/\D/g, '').slice(0, 6);

  async function submit() {
    setBusy(true);
    setError(null);
    const err = await props.onSubmit(digits);
    setBusy(false);
    if (err) setError(err);
    else {
      setCode('');
      props.onClose();
    }
  }

  return (
    <Modal visible={props.visible} transparent animationType="fade" onRequestClose={props.onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }} onPress={props.onClose} accessibilityLabel="Fermer">
        <Pressable
          onPress={() => {}}
          style={{
            backgroundColor: colors.surface,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            padding: space.lg,
            paddingBottom: insets.bottom + space.lg,
            gap: space.md,
          }}>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }} accessibilityRole="header">
            {props.title}
          </Text>
          <Muted>{props.hint}</Muted>
          <TextInput
            value={digits}
            onChangeText={setCode}
            keyboardType="number-pad"
            inputMode="numeric"
            autoFocus
            maxLength={7}
            placeholder="000000"
            placeholderTextColor={colors.border}
            accessibilityLabel="Code à 6 chiffres"
            onSubmitEditing={() => digits.length === 6 && submit()}
            style={{
              fontSize: 32,
              fontWeight: '800',
              letterSpacing: 10,
              textAlign: 'center',
              color: colors.text,
              borderWidth: 1,
              borderColor: error ? colors.danger : colors.border,
              borderRadius: radius.md,
              paddingVertical: space.md,
              fontVariant: ['tabular-nums'],
            }}
          />
          <ErrorText message={error} />
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button title="Annuler" variant="secondary" onPress={props.onClose} style={{ flex: 1 }} />
            <Button title={props.confirmLabel} onPress={submit} disabled={digits.length !== 6} loading={busy} style={{ flex: 1 }} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
