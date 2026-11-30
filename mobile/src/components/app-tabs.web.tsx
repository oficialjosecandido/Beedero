import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import { Pressable, StyleSheet, View } from 'react-native';

import { Brand, MaxContentWidth, Spacing } from '@/constants/theme';
import { ThemedText } from '@/components/themed-text';

const TABS = [
  { name: 'feed', href: '/(app)', label: 'Feed' },
  { name: 'discover', href: '/(app)/discover', label: 'Discover' },
  { name: 'messages', href: '/(app)/messages', label: 'Messages' },
  { name: 'profile', href: '/(app)/profile', label: 'Profile' },
  { name: 'more', href: '/(app)/more', label: 'More' },
] as const;

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%', backgroundColor: Brand.bg }} />
      <TabList asChild>
        <CustomTabList>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <TabButton>{tab.label}</TabButton>
            </TabTrigger>
          ))}
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({ children, isFocused, ...props }: TabTriggerSlotProps) {
  const { ref: _ref, ...rest } = props;
  return (
    <Pressable {...rest} style={({ pressed }) => pressed && styles.pressed}>
      <View style={[styles.tabButtonView, isFocused && styles.tabButtonSelected]}>
        <ThemedText type="small" style={{ color: isFocused ? Brand.black : Brand.white }}>
          {children}
        </ThemedText>
      </View>
    </Pressable>
  );
}

export function CustomTabList({ children, style, ...props }: TabListProps) {
  return (
    <View {...props} style={[styles.tabList, style]}>
      <View style={styles.inner}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabList: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingBottom: Spacing.three,
    backgroundColor: Brand.black,
  },
  inner: {
    flexDirection: 'row',
    gap: Spacing.two,
    maxWidth: MaxContentWidth,
    width: '100%',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  tabButtonView: {
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: 999,
  },
  tabButtonSelected: {
    backgroundColor: Brand.yellow,
  },
  pressed: {
    opacity: 0.7,
  },
});
