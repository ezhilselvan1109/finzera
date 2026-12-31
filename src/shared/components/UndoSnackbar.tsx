import { LinkButton, Surface } from 'heroui-native';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '@theme/theme';

export interface UndoSnackbarProps {
  visible: boolean;
  message: string;
  actionLabel?: string;
  onUndo: () => void;
  onDismiss: () => void;
  durationMs?: number;
  testID?: string;
}

export function UndoSnackbar({
  visible,
  message,
  actionLabel = 'Undo',
  onUndo,
  onDismiss,
  durationMs = 8000,
  testID,
}: UndoSnackbarProps) {
  const { tokens, herouiAdapter } = useAppTheme();
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!visible) return;
    if (typeof AccessibilityInfo?.announceForAccessibility === 'function') {
      AccessibilityInfo.announceForAccessibility(message);
    }
    const timer = setTimeout(() => {
      onDismissRef.current();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [visible, message, durationMs]);

  if (!visible) {
    return null;
  }

  return (
    <Surface
      testID={testID}
      variant="secondary"
      background={null}
      accessibilityLiveRegion="polite"
      style={[
        styles.container,
        tokens.elevation.floating,
        {
          backgroundColor: tokens.colors.surfaceElevated,
          borderColor: tokens.colors.border,
          borderRadius: tokens.radius.md,
          paddingHorizontal: tokens.spacing.md,
          paddingVertical: tokens.spacing.sm,
        },
      ]}
    >
      <Text
        numberOfLines={2}
        style={{
          color: tokens.colors.textPrimary,
          fontSize: tokens.typography.bodyMd.fontSize,
          flex: 1,
        }}
      >
        {message}
      </Text>
      <LinkButton
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
        onPress={onUndo}
        style={styles.undoBtn}
      >
        <LinkButton.Label
          style={{
            color: herouiAdapter.accentText,
            fontSize: tokens.typography.labelMd.fontSize,
            fontWeight: '700',
          }}
        >
          {actionLabel}
        </LinkButton.Label>
      </LinkButton>
    </Surface>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 12,
  },
  undoBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
