import { useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import type { MainTabKey } from '@navigation/types';
import { useAppTheme } from '@theme/theme';
import { AppIcon, type AppIconName } from './AppIcon';

export interface CanonicalTabDefinition {
  readonly key: MainTabKey;
  readonly label: string;
  readonly icon: AppIconName;
}

export const CANONICAL_BOTTOM_TABS: ReadonlyArray<CanonicalTabDefinition> = [
  { key: 'Home', label: 'Home', icon: 'home' },
  { key: 'Transactions', label: 'Transactions', icon: 'transactions' },
  { key: 'Calendar', label: 'Calendar', icon: 'calendar' },
  { key: 'Analysis', label: 'Analysis', icon: 'chart' },
  { key: 'More', label: 'More', icon: 'more' },
];

export interface BottomTabBarProps {
  activeTab: MainTabKey;
  onSelectTab: (tab: MainTabKey) => void;
  includeBottomSafeArea?: boolean;
  testID?: string;
}

export function BottomTabBar({
  activeTab,
  onSelectTab,
  includeBottomSafeArea = false,
  testID,
}: BottomTabBarProps) {
  const { tokens } = useAppTheme();
  const safeInsets = useContext(SafeAreaInsetsContext);
  const bottomInset = includeBottomSafeArea ? (safeInsets?.bottom ?? 0) : 0;

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.bar,
        tokens.elevation.sheet,
        {
          backgroundColor: tokens.colors.navigationBackground,
          borderTopColor: tokens.colors.divider,
          paddingBottom: tokens.spacing.xs + bottomInset,
          paddingTop: tokens.spacing.xs,
          minHeight: tokens.sizing.bottomTabBarHeightDp + bottomInset,
        },
      ]}
    >
      {CANONICAL_BOTTOM_TABS.map((tab) => {
        const selected = activeTab === tab.key;
        const tint = selected ? tokens.colors.primary : tokens.colors.textMuted;

        return (
          <Pressable
            key={tab.key}
            testID={`tab-${tab.key.toLowerCase()}`}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={`${tab.label} tab`}
            onPress={() => onSelectTab(tab.key)}
            style={({ pressed }) => [
              styles.tabItem,
              {
                minHeight: tokens.minTouchTargetDp,
                minWidth: tokens.minTouchTargetDp,
                borderRadius: tokens.radius.md,
                backgroundColor: selected
                  ? tokens.colors.primarySoft
                  : pressed
                    ? tokens.colors.surfacePressed
                    : 'transparent',
              },
            ]}
          >
            <AppIcon name={tab.icon} size={20} color={tint} />
            <Text
              numberOfLines={1}
              style={{
                color: tint,
                fontSize: tokens.typography.overlineXs.fontSize,
                fontWeight: selected ? '700' : '500',
              }}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingHorizontal: 6,
    gap: 2,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
});
