import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';

import { Badge, Button, Card, ErrorText, Label, Muted, Screen, Title, Bullets } from '@/components/ui';
import { colors, radius, space } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';
import type { IdentityCheck } from '@/lib/types';

type Shot = { uri: string } | null;

async function takePhoto(front: boolean): Promise<Shot> {
  // Sur le web (aperçu), la caméra n'est pas disponible : on choisit un fichier.
  if (Platform.OS === 'web') {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.7 });
    return r.canceled ? null : { uri: r.assets[0].uri };
  }
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error("Autorisez l'appareil photo dans les réglages.");
  const r = await ImagePicker.launchCameraAsync({
    mediaTypes: 'images',
    quality: 0.7,
    cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back,
  });
  return r.canceled ? null : { uri: r.assets[0].uri };
}

export default function Verification() {
  const { session, profile, refreshProfile } = useAuth();
  const userId = session!.user.id;
  const [check, setCheck] = useState<IdentityCheck | null>(null);
  const [loading, setLoading] = useState(true);
  const [idPhoto, setIdPhoto] = useState<Shot>(null);
  const [selfie, setSelfie] = useState<Shot>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase
      .from('identity_checks')
      .select('id, status, reason, created_at')
      .order('created_at', { ascending: false })
      .limit(1);
    const last = ((data ?? []) as IdentityCheck[])[0] ?? null;
    setCheck(last);
    setLoading(false);
    if (last?.status === 'validee') refreshProfile();
  }, [refreshProfile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Pendant l'attente, on revérifie régulièrement tant que l'écran est ouvert
  useEffect(() => {
    if (check?.status !== 'en_attente') return;
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [check?.status, load]);

  async function pick(kind: 'id' | 'selfie') {
    setError(null);
    try {
      const shot = await takePhoto(kind === 'selfie');
      if (shot) (kind === 'id' ? setIdPhoto : setSelfie)(shot);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function upload(uri: string, name: string) {
    const path = `${userId}/${name}-${Date.now()}.jpg`;
    const bytes = await (await fetch(uri)).arrayBuffer();
    const { error } = await supabase.storage.from('identites').upload(path, bytes, { contentType: 'image/jpeg' });
    if (error) throw error;
    return path;
  }

  async function send() {
    if (!idPhoto || !selfie) return;
    setSending(true);
    setError(null);
    try {
      const id_photo_path = await upload(idPhoto.uri, 'piece');
      const selfie_path = await upload(selfie.uri, 'selfie');
      const { error } = await supabase.from('identity_checks').insert({ user_id: userId, id_photo_path, selfie_path });
      if (error) throw error;
      setIdPhoto(null);
      setSelfie(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (loading) return <ActivityIndicator style={{ marginTop: space.xxl }} color={colors.primary} />;

  if (profile?.verified) {
    return (
      <Screen>
        <Title subtitle="Le badge « Identité vérifiée » apparaît à côté de vos initiales.">Identité vérifiée ✓</Title>
        <Button title="Retour" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  if (check?.status === 'en_attente') {
    return (
      <Screen>
        <Title subtitle="Un membre de l'équipe Papeles compare votre pièce et votre selfie, en général sous 48 h.">
          Vérification en cours
        </Title>
        <Badge label="En attente" tone="warning" />
        <Muted>Vous pouvez continuer à utiliser l'app en attendant.</Muted>
        <Button title="Retour" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Title subtitle="Les membres vérifiés inspirent plus confiance : leurs demandes sont plus souvent acceptées.">
        Vérifier mon identité
      </Title>

      {check?.status === 'refusee' ? (
        <Card style={{ backgroundColor: colors.dangerSoft, borderColor: colors.dangerSoft }}>
          <Label>La dernière vérification n'a pas abouti</Label>
          <Muted>{check.reason ?? 'Photos illisibles ou incomplètes.'} Vous pouvez recommencer.</Muted>
        </Card>
      ) : null}

      <PhotoStep
        n={1}
        title="Votre pièce d'identité"
        hint="Carte d'identité, passeport ou titre de séjour, recto, bien lisible et sans reflet."
        shot={idPhoto}
        onPress={() => pick('id')}
      />
      <PhotoStep
        n={2}
        title="Un selfie"
        hint="Visage bien éclairé, sans lunettes de soleil ni casquette."
        shot={selfie}
        onPress={() => pick('selfie')}
      />

      <Card>
        <Label>Vos données</Label>
        <Bullets
          items={[
            "Les photos ne sont visibles que par l'équipe Papeles, jamais par les autres membres.",
            'Elles sont supprimées dès la vérification terminée.',
            'Seul le badge « Identité vérifiée » est affiché.',
          ]}
        />
      </Card>

      <ErrorText message={error} />
      <Button title="Envoyer pour vérification" onPress={send} loading={sending} disabled={!idPhoto || !selfie} />
    </Screen>
  );
}

function PhotoStep(props: { n: number; title: string; hint: string; shot: Shot; onPress: () => void }) {
  return (
    <Pressable onPress={props.onPress} accessibilityRole="button">
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radius.md,
            backgroundColor: colors.primarySoft,
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}>
          {props.shot ? (
            <Image source={{ uri: props.shot.uri }} style={{ width: 64, height: 64 }} contentFit="cover" />
          ) : (
            <Text style={{ fontSize: 22, fontWeight: '700', color: colors.primary }}>{props.n}</Text>
          )}
        </View>
        <View style={{ flex: 1, gap: space.xs }}>
          <Label>{props.title}</Label>
          <Muted>{props.shot ? '✓ Photo prise — touchez pour la refaire' : props.hint}</Muted>
        </View>
      </Card>
    </Pressable>
  );
}
