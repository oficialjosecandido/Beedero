import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { Brand, FontFamily } from '@/constants/theme';

function tabIcon(name: keyof typeof Ionicons.glyphMap) {
  return ({ color, size }: { color: unknown; size: number }) => (
    <Ionicons name={name} color={typeof color === 'string' ? color : '#ffffff'} size={size} />
  );
}

export default function AppLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: Brand.black,
          borderTopColor: 'rgba(255,255,255,0.1)',
        },
        tabBarActiveTintColor: Brand.yellow,
        tabBarInactiveTintColor: Brand.faint,
        tabBarLabelStyle: {
          fontFamily: FontFamily.medium,
          fontSize: 11,
        },
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: 'Feed', tabBarIcon: tabIcon('newspaper-outline') }}
      />
      <Tabs.Screen
        name="discover"
        options={{ title: 'Discover', tabBarIcon: tabIcon('search-outline') }}
      />
      <Tabs.Screen
        name="messages"
        options={{ title: 'Messages', tabBarIcon: tabIcon('chatbubble-outline') }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: 'My profile', tabBarIcon: tabIcon('person-outline') }}
      />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: tabIcon('ellipsis-horizontal') }} />
    </Tabs>
  );
}
