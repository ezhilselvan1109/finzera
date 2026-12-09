import { useContext, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { useKeyboardOverlap } from '@shared/hooks/useKeyboardOverlap';
import { useAppTheme } from '@theme/theme';

export interface PageSurfaceProps {
  children: ReactNode;
  scrollable?: boolean;
  keyboardAware?: boolean;
  overlapHeader?: boolean;
  surfaceTone?: 'surface' | 'background';
  stickyFooter?: ReactNode;
  safeBottom?: boolean;
  contentContainerStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function PageSurface({
  children,
  scrollable = true,
  keyboardAware = false,
  overlapHeader = true,
  surfaceTone = 'background',
  stickyFooter,
  safeBottom = false,
  contentContainerStyle,
  style,
  testID,
}: PageSurfaceProps) {
  const { tokens } = useAppTheme();
  const safeInsets = useContext(SafeAreaInsetsContext);
  const { keyboardOverlapPadding, onContainerLayout } = useKeyboardOverlap(keyboardAware);

  const bg = surfaceTone === 'surface' ? tokens.colors.surface : tokens.colors.background;
  const bottomInset = safeBottom ? (safeInsets?.bottom ?? 0) : 0;

  const body = scrollable ? (
    <ScrollView
      style={styles.flex}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[
        {
          padding: tokens.spacing.md,
          gap: tokens.spacing.mdCompact,
          paddingBottom: tokens.spacing.lg + (stickyFooter ? 0 : bottomInset),
        },
        contentContainerStyle,
      ]}
    >
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.flex,
        {
          padding: tokens.spacing.md,
          gap: tokens.spacing.mdCompact,
          paddingBottom: tokens.spacing.md + (stickyFooter ? 0 : bottomInset),
        },
        contentContainerStyle,
      ]}
    >
      {children}
    </View>
  );

  const container = (
    <View
      testID={testID}
      onLayout={keyboardAware ? onContainerLayout : undefined}
      style={[
        styles.surface,
        {
          backgroundColor: bg,
          borderTopLeftRadius: overlapHeader ? tokens.radius.modal : 0,
          borderTopRightRadius: overlapHeader ? tokens.radius.modal : 0,
          marginTop: overlapHeader ? -14 : 0,
          paddingBottom: keyboardAware ? keyboardOverlapPadding : 0,
        },
        style,
      ]}
    >
      {body}
      {stickyFooter ? (
        <View
          style={{
            paddingHorizontal: tokens.spacing.md,
            paddingTop: tokens.spacing.sm,
            paddingBottom: tokens.spacing.md + bottomInset,
            borderTopWidth: 1,
            borderTopColor: tokens.colors.divider,
            backgroundColor: tokens.colors.surface,
          }}
        >
          {stickyFooter}
        </View>
      ) : null}
    </View>
  );

  if (keyboardAware && Platform.OS === 'ios') {
    return (
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {container}
      </KeyboardAvoidingView>
    );
  }
  return container;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  surface: { flex: 1, overflow: 'hidden' },
});
