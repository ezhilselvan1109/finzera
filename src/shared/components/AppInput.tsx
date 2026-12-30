import { Description, FieldError, Input, Label, TextArea, TextField } from 'heroui-native';
import { useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type KeyboardTypeOptions,
  type ReturnKeyTypeOptions,
} from 'react-native';
import { useAppTheme } from '@theme/theme';
import { AppIcon } from './AppIcon';

export interface AppInputProps {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string;
  helperText?: string;
  required?: boolean;
  multiline?: boolean;
  maxLength?: number;
  keyboardType?: KeyboardTypeOptions;
  returnKeyType?: ReturnKeyTypeOptions;
  secureTextEntry?: boolean;
  editable?: boolean;
  leftAdornment?: ReactNode;
  rightAdornment?: ReactNode;
  onBlur?: () => void;
  onSubmitEditing?: () => void;
  testID?: string;
}

export function AppInput({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  helperText,
  required = false,
  multiline = false,
  maxLength,
  keyboardType = 'default',
  returnKeyType,
  secureTextEntry = false,
  editable = true,
  leftAdornment,
  rightAdornment,
  onBlur,
  onSubmitEditing,
  testID,
}: AppInputProps) {
  const { tokens } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const hasError = Boolean(error && error.trim().length > 0);
  const borderColor = hasError
    ? tokens.colors.error
    : focused
      ? tokens.colors.borderFocus
      : tokens.colors.border;

  const sharedInputProps = {
    testID,
    value,
    onChangeText,
    placeholder,
    placeholderTextColor: tokens.colors.textDisabled,
    maxLength,
    keyboardType,
    returnKeyType,
    secureTextEntry: secureTextEntry && !revealed,
    editable,
    isInvalid: hasError,
    isDisabled: !editable,
    accessibilityLabel: label,
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      onBlur?.();
    },
    onSubmitEditing,
    style: [
      styles.input,
      {
        color: editable ? tokens.colors.textPrimary : tokens.colors.textDisabled,
        fontSize: tokens.typography.bodyLg.fontSize,
        minHeight: multiline ? 72 : 48,
        textAlignVertical: multiline ? ('top' as const) : ('center' as const),
        backgroundColor: 'transparent',
        borderWidth: 0,
        paddingHorizontal: 0,
      },
    ],
  };

  return (
    <TextField isInvalid={hasError} isDisabled={!editable} style={styles.wrapper}>
      <Label isRequired={required} isInvalid={hasError} style={{ marginBottom: tokens.spacing.xs }}>
        <Label.Text
          style={{
            color: hasError ? tokens.colors.error : tokens.colors.textSecondary,
            fontSize: tokens.typography.labelMd.fontSize,
            fontWeight: tokens.typography.labelMd.fontWeight,
          }}
        >
          {label}
        </Label.Text>
      </Label>

      <View
        style={[
          styles.inputBox,
          {
            minHeight: multiline ? 88 : 50,
            borderRadius: tokens.radius.md,
            borderWidth: focused || hasError ? 1.5 : 1,
            borderColor,
            backgroundColor: editable ? tokens.colors.inputBackground : tokens.colors.surfaceAlt,
            opacity: editable ? 1 : 0.68,
            paddingHorizontal: tokens.spacing.mdCompact,
          },
        ]}
      >
        {leftAdornment ? <View style={styles.adornment}>{leftAdornment}</View> : null}

        {multiline ? (
          <TextArea {...sharedInputProps} multiline />
        ) : (
          <Input {...sharedInputProps} multiline={false} />
        )}

        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={revealed ? `Hide ${label}` : `Show ${label}`}
            onPress={() => setRevealed((v) => !v)}
            style={styles.iconTarget}
          >
            <AppIcon name={revealed ? 'eyeOff' : 'eye'} size={18} color={tokens.colors.textMuted} />
          </Pressable>
        ) : null}

        {rightAdornment ? <View style={styles.adornment}>{rightAdornment}</View> : null}
      </View>

      {hasError ? (
        <FieldError
          accessibilityRole="alert"
          textProps={{
            style: {
              color: tokens.colors.error,
              fontSize: tokens.typography.captionSm.fontSize,
            },
          }}
          style={{ marginTop: tokens.spacing.xs }}
        >
          {error}
        </FieldError>
      ) : helperText ? (
        <Description
          style={{
            color: tokens.colors.textMuted,
            fontSize: tokens.typography.captionSm.fontSize,
            marginTop: tokens.spacing.xs,
          }}
        >
          {helperText}
        </Description>
      ) : null}
    </TextField>
  );
}

const styles = StyleSheet.create({
  wrapper: { width: '100%' },
  inputBox: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, paddingVertical: 8 },
  adornment: { alignItems: 'center', justifyContent: 'center' },
  iconTarget: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
