import { useEffect, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppButton } from './AppButton';
import { AppIcon } from './AppIcon';
import { resolveToneColors } from './StatusPill';

export interface ConfirmationModalProps {
  visible: boolean;
  tone: 'warning' | 'danger' | 'info';
  title: string;
  description: string;
  bulletWarnings?: string[];
  requireCheckboxText?: string;
  confirmLabel: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testID?: string;
}

export function ConfirmationModal({
  visible,
  tone,
  title,
  description,
  bulletWarnings,
  requireCheckboxText,
  confirmLabel,
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
  onCancel,
  testID,
}: ConfirmationModalProps) {
  const { tokens } = useAppTheme();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    if (!visible) {
      setChecked(false);
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!loading) onCancel();
      return true;
    });
    return () => sub.remove();
  }, [visible, loading, onCancel]);

  const tonePalette = resolveToneColors(tokens, tone);
  const confirmDisabled = Boolean(requireCheckboxText && !checked);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!loading) onCancel();
      }}
      statusBarTranslucent
    >
      <View style={[styles.backdrop, { backgroundColor: tokens.colors.overlayScrim }]}>
        <View
          testID={testID}
          accessibilityRole="alert"
          style={[
            styles.dialog,
            {
              backgroundColor: tokens.colors.surface,
              borderColor: tokens.colors.border,
              borderRadius: tokens.radius.modal,
              padding: tokens.spacing.lg,
              gap: tokens.spacing.mdCompact,
              ...tokens.elevation.sheet,
            },
          ]}
        >
          <View
            style={[
              styles.toneBadge,
              {
                backgroundColor: tonePalette.bg,
                borderColor: tonePalette.border,
                borderRadius: tokens.radius.pill,
              },
            ]}
          >
            <Text style={{ color: tonePalette.text, fontSize: 12, fontWeight: '700' }}>
              {tone === 'danger' ? 'High-Impact Action' : tone === 'warning' ? 'Confirm Carefully' : 'Please Confirm'}
            </Text>
          </View>

          <Text
            style={{
              color: tokens.colors.textPrimary,
              fontSize: tokens.typography.headingLg.fontSize,
              fontWeight: tokens.typography.headingLg.fontWeight,
            }}
          >
            {title}
          </Text>
          <Text
            style={{
              color: tokens.colors.textSecondary,
              fontSize: tokens.typography.bodyMd.fontSize,
              lineHeight: 20,
            }}
          >
            {description}
          </Text>

          {bulletWarnings && bulletWarnings.length > 0 ? (
            <View style={{ gap: 6 }}>
              {bulletWarnings.map((item) => (
                <Text
                  key={item}
                  style={{
                    color: tokens.colors.textSecondary,
                    fontSize: tokens.typography.captionSm.fontSize,
                  }}
                >
                  • {item}
                </Text>
              ))}
            </View>
          ) : null}

          {requireCheckboxText ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityLabel={requireCheckboxText}
              accessibilityState={{ checked }}
              onPress={() => setChecked((c) => !c)}
              style={styles.checkboxRow}
            >
              <View
                style={[
                  styles.checkboxBox,
                  {
                    borderColor: checked ? tokens.colors.primary : tokens.colors.border,
                    backgroundColor: checked ? tokens.colors.primary : 'transparent',
                  },
                ]}
              >
                {checked ? <AppIcon name="check" size={14} color={tokens.colors.primaryText} /> : null}
              </View>
              <Text style={{ color: tokens.colors.textPrimary, flex: 1, fontSize: 13 }}>
                {requireCheckboxText}
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.actions}>
            <View style={styles.actionItem}>
              <AppButton title={cancelLabel} onPress={onCancel} variant="outline" disabled={loading} />
            </View>
            <View style={styles.actionItem}>
              <AppButton
                title={confirmLabel}
                onPress={onConfirm}
                variant={tone === 'danger' ? 'destructive' : 'primary'}
                loading={loading}
                disabled={confirmDisabled}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
  },
  toneBadge: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
  },
  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  actionItem: {
    flex: 1,
  },
});
