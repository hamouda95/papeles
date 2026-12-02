import { Tabs } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Platform, Text } from 'react-native';

import { colors } from '@/constants/theme';
import { useNotifications } from '@/lib/notifications';

// Mobile : vraie barre d'onglets native (iOS / Android).
function MobileTabs() {
  const { unread, unreadMessages } = useNotifications();
  return (
    <NativeTabs backgroundColor={colors.surface} labelVisibilityMode="labeled" labelStyle={{ selected: { color: colors.primary } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Chercher</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="trajets">
        <NativeTabs.Trigger.Label>Trajets</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="airplane" md="flight" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="demandes">
        <NativeTabs.Trigger.Label>Demandes</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'envelope', selected: 'envelope.fill' }} md="mail" />
        {unread > 0 ? <NativeTabs.Trigger.Badge>{String(unread)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="messages">
        <NativeTabs.Trigger.Label>Messages</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} md="chat" />
        {unreadMessages > 0 ? <NativeTabs.Trigger.Badge>{String(unreadMessages)}</NativeTabs.Trigger.Badge> : null}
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
    // Décoratif : le lecteur d'écran lit déjà le nom de l'onglet
    return (
      <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }} aria-hidden importantForAccessibility="no" accessibilityElementsHidden>
        {glyph}
      </Text>
    );
  };

function WebTabs() {
  const { unread, unreadMessages } = useNotifications();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Chercher', tabBarIcon: icon('🔍') }} />
      <Tabs.Screen name="trajets" options={{ title: 'Trajets', tabBarIcon: icon('✈️') }} />
      <Tabs.Screen
        name="demandes"
        options={{
          title: 'Demandes',
          tabBarIcon: icon('✉️'),
          tabBarBadge: unread > 0 ? unread : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: '#fff', fontSize: 11 },
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: 'Messages',
          tabBarIcon: icon('💬'),
          tabBarBadge: unreadMessages > 0 ? unreadMessages : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.accent, color: '#fff', fontSize: 11 },
        }}
      />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}

export default function TabsLayout() {
  return Platform.OS === 'web' ? <WebTabs /> : <MobileTabs />;
}
