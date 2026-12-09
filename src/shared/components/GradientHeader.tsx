import { useContext, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useAppTheme } from '@theme/theme';
import { AppIcon } from './AppIcon';
import { GradientSurface } from './GradientSurface';

export interface GradientHeaderProps {
  title: string;
  subtitle?: string;
  showBrandMark?: boolean;
  onBack?: () => void;
  backAccessibilityLabel?: string;
  rightSlot?: ReactNode;
  children?: ReactNode;
  includeTopSafeArea?: boolean;
  overlapBottom?: boolean;
  testID?: string;
}

export function GradientHeader({
  title,
  subtitle,
  showBrandMark = false,
  onBack,
  backAccessibilityLabel = 'Go back',
  rightSlot,
  children,
  includeTopSafeArea = false,
  overlapBottom = true,
  testID,
}: GradientHeaderProps) {
  const { tokens } = useAppTheme();
  const safeInsets = useContext(SafeAreaInsetsContext);
  const topInset = includeTopSafeArea ? (safeInsets?.top ?? 0) : 0;

  return (
    <GradientSurface
      testID={testID}
      preset="header"
      style={[
        styles.container,
        {
          paddingTop: topInset + tokens.spacing.mdCompact,
          paddingHorizontal: tokens.spacing.md,
          paddingBottom: overlapBottom ? tokens.spacing.lg : tokens.spacing.md,
        },
      ]}
    >
      {showBrandMark ? (
        <View style={[styles.brandRow, { marginBottom: tokens.spacing.xs }]}>
          <View
            style={[
              styles.brandBadge,
              {
                backgroundColor: tokens.colors.headerSurface,
                borderColor: tokens.colors.headerBorder,
                borderRadius: tokens.radius.sm,
              },
            ]}
          >
            <Text style={[styles.brandGlyph, { color: tokens.colors.headerText }]}>F</Text>
          </View>
          <Text
            style={[
              styles.brandWordmark,
              {
                color: tokens.colors.headerText,
                fontSize: tokens.typography.labelMd.fontSize,
              },
            ]}
          >
            Finzera
          </Text>
        </View>
      ) : null}

      <View style={styles.titleRow}>
        {onBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={backAccessibilityLabel}
            onPress={onBack}
            style={({ pressed }) => [
              styles.backBtn,
              {
                minWidth: tokens.minTouchTargetDp,
                minHeight: tokens.minTouchTargetDp,
                borderRadius: tokens.radius.md,
                backgroundColor: pressed ? tokens.colors.headerSurface : 'transparent',
              },
            ]}
          >
            <AppIcon name="arrowLeft" size={22} color={tokens.colors.headerText} />
          </Pressable>
        ) : null}

        <View style={styles.titleCol}>
          <Text
            numberOfLines={1}
            style={{
              color: tokens.colors.headerText,
              fontSize: tokens.typography.headingXl.fontSize,
              fontWeight: tokens.typography.headingXl.fontWeight,
              letterSpacing: tokens.typography.headingXl.letterSpacing,
            }}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              numberOfLines={1}
              style={{
                color: tokens.colors.headerSubtext,
                fontSize: tokens.typography.captionSm.fontSize,
                marginTop: 2,
              }}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : null}
      </View>

      {children ? <View style={{ marginTop: tokens.spacing.sm }}>{children}</View> : null}
    </GradientSurface>
  );
}

const styles = StyleSheet.create({
  container: {},
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandBadge: {
    width: 24,
    height: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandGlyph: {
    fontWeight: '800',
    fontSize: 13,
  },
  brandWordmark: {
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  backBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  titleCol: {
    flex: 1,
  },
  rightSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
});
