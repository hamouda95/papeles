import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, Text } from 'react-native';

import { colors } from '@/constants/theme';

// Mobile : vraie barre d'onglets native (iOS / Android).
function MobileTabs() {
  return (
    <NativeTabs backgroundColor={colors.surface} labelStyle={{ selected: { color: colors.primary } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Rechercher</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="trajets">
        <NativeTabs.Trigger.Label>Mes trajets</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="airplane" md="flight" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="demandes">
        <NativeTabs.Trigger.Label>Demandes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'envelope', selected: 'envelope.fill' }} md="mail" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profil">
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}

// Web (aperçu en ligne) : barre d'onglets classique en bas de l'écran.
const icon = (glyph: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>{glyph}</Text>;
  };

function WebTabs() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Rechercher', tabBarIcon: icon('🔍') }} />
      <Tabs.Screen name="trajets" options={{ title: 'Mes trajets', tabBarIcon: icon('✈️') }} />
      <Tabs.Screen name="demandes" options={{ title: 'Demandes', tabBarIcon: icon('✉️') }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}

export default function TabsLayout() {
  return Platform.OS === 'web' ? <WebTabs /> : <MobileTabs />;
}
