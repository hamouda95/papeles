import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { colors, radius } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

// Le bucket est privé : on demande une URL signée valable 1 h.
export function MessagePhoto({ path }: { path: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    supabase.storage
      .from('remises')
      .createSignedUrl(path, 3600)
      .then(({ data }) => {
        if (alive) setUrl(data?.signedUrl ?? null);
      });
    return () => {
      alive = false;
    };
  }, [path]);

  return (
    <View style={{ width: 220, height: 220, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.border }}>
      {url ? (
        <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="cover" transition={150} />
      ) : (
        <ActivityIndicator style={{ flex: 1 }} color={colors.primary} />
      )}
    </View>
  );
}
