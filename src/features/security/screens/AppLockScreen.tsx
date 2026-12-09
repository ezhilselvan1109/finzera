import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Image,
  Keyboard,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import {
  syncFlagSecurePreference,
  useFlagSecureScreen,
} from '@infra/security/FlagSecureService';
import {
  AppButton,
  AppIcon,
  AppInput,
  BottomSheetModal,
  ConfirmationModal,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pinEmblem = require('../../../../assets/adaptive-icon.png') as number;

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['Bio', '0', 'Del'],
] as const;

export interface AppLockScreenProps {
  visible: boolean;
  onUnlocked?: () => void;
  onCancel?: () => void;
  subtitleOverride?: string;
  testID?: string;
}

export function AppLockScreen({
  visible,
  onUnlocked,
  onCancel,
  subtitleOverride,
  testID,
}: AppLockScreenProps) {
  const { resolvedMode, tokens } = useAppTheme();
  const displayName = useSessionStore((s) => s.preferences.regional.displayName);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useFlagSecureScreen('app-lock', visible);

  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [showForgotSheet, setShowForgotSheet] = useState(false);
  const [showWipeConfirm, setShowWipeConfirm] = useState(false);
  const [wipeConfirmInput, setWipeConfirmInput] = useState('');
  const [wipeError, setWipeError] = useState<string | null>(null);

  const syncLockoutAndBiometrics = useCallback(async () => {
    try {
      const container = getAppContainer();
      const [lockState, prefs, bioCap] = await Promise.all([
        container.securityUseCases.getLockoutState(),
        container.securityUseCases.loadPreferences(),
        container.securityUseCases.getBiometricCapability(),
      ]);
      setLockoutSeconds(Math.ceil(lockState.remainingLockoutMs / 1000));
      setBiometricAvailable(prefs.security.biometricEnabled && bioCap.available);
      await syncFlagSecurePreference(prefs.security.flagSecureEnabled);
    } catch {
      setBiometricAvailable(false);
    }
  }, []);

  useEffect(() => {
    if (!visible) {
      setPin('');
      setErrorMsg(null);
      setShowForgotSheet(false);
      setShowWipeConfirm(false);
      setWipeConfirmInput('');
      setWipeError(null);
      return;
    }
    Keyboard.dismiss();
    syncLockoutAndBiometrics().catch(() => undefined);

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showWipeConfirm) {
        setShowWipeConfirm(false);
        return true;
      }
      if (showForgotSheet) {
        setShowForgotSheet(false);
        return true;
      }
      if (onCancelRef.current) {
        onCancelRef.current();
        return true;
      }
      BackHandler.exitApp();
      return true;
    });
    return () => sub.remove();
  }, [visible, showForgotSheet, showWipeConfirm, syncLockoutAndBiometrics]);

  useEffect(() => {
    if (!visible || lockoutSeconds <= 0) return;
    const timer = setInterval(() => {
      setLockoutSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, lockoutSeconds]);

  const handleBiometric = async () => {
    if (busy || lockoutSeconds > 0 || !biometricAvailable) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await getAppContainer().securityUseCases.attemptBiometricUnlock();
      if (res.unlocked) {
        setPin('');
        onUnlocked?.();
      } else {
        setErrorMsg(res.reason ?? 'Use your local PIN to unlock.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyPin = async () => {
    if (busy || lockoutSeconds > 0) return;
    if (pin.length < 4) {
      setErrorMsg('Enter your 4 to 6 digit App PIN.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await getAppContainer().securityUseCases.verifyPin(pin, {
        unlockSession: !onCancelRef.current,
      });
      if (res.valid) {
        setPin('');
        onUnlocked?.();
      } else {
        setPin('');
        setLockoutSeconds(Math.ceil(res.remainingLockoutMs / 1000));
        setErrorMsg(res.error ?? 'Incorrect PIN.');
      }
    } catch (err) {
      setPin('');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to verify PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleKeyPress = (key: string) => {
    if (busy || lockoutSeconds > 0) return;
    if (key === 'Del') {
      setPin((p) => p.slice(0, -1));
      return;
    }
    if (key === 'Bio') {
      handleBiometric().catch(() => undefined);
      return;
    }
    if (pin.length < 6) {
      setErrorMsg(null);
      setPin((p) => p + key);
    }
  };

  const handleConfirmLocalErase = async () => {
    setBusy(true);
    setWipeError(null);
    try {
      await getAppContainer().securityUseCases.eraseLocalDataAndReset(wipeConfirmInput);
      setShowWipeConfirm(false);
      setShowForgotSheet(false);
      onUnlocked?.();
    } catch (err) {
      setWipeError(err instanceof Error ? err.message : 'Unable to reset local workspace.');
    } finally {
      setBusy(false);
    }
  };

  if (!visible) {
    return null;
  }

  return (
    <View
      testID={testID ?? 'app-lock-overlay'}
      accessibilityViewIsModal
      importantForAccessibility="yes"
      style={[
        StyleSheet.absoluteFill,
        {
          zIndex: 9999,
          elevation: 9999,
          backgroundColor: tokens.colors.background,
        },
      ]}
    >
      <StatusBar
        barStyle={resolvedMode === 'light' ? 'dark-content' : 'light-content'}
        backgroundColor={tokens.colors.background}
      />
      <SafeAreaView style={[styles.safe, { backgroundColor: tokens.colors.background }]}>
        <View style={[styles.content, { padding: tokens.spacing.lg }]}>
          <View style={styles.topHeader}>
            <View
              style={[
                styles.emblemCircle,
                tokens.elevation.card,
                {
                  backgroundColor: '#FFFFFF',
                  borderColor: tokens.colors.border,
                  borderRadius: tokens.radius.pill,
                },
              ]}
            >
              <Image source={pinEmblem} style={styles.emblemImg} resizeMode="contain" />
            </View>
            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingXl.fontSize,
                fontWeight: '700',
              }}
            >
              Finzera Locked
            </Text>
            <Text
              style={{
                color: tokens.colors.textSecondary,
                fontSize: tokens.typography.bodyMd.fontSize,
                textAlign: 'center',
              }}
            >
              {subtitleOverride ?? `Enter App PIN to unlock ${displayName}.`}
            </Text>
          </View>

          <View style={styles.dotsRow} accessibilityLabel={`${pin.length} PIN digits entered`}>
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const filled = idx < pin.length;
              return (
                <View
                  key={idx}
                  style={[
                    styles.dot,
                    {
                      borderColor: filled ? tokens.colors.primary : tokens.colors.border,
                      backgroundColor: filled ? tokens.colors.primary : tokens.colors.surfaceAlt,
                    },
                  ]}
                />
              );
            })}
          </View>

          {lockoutSeconds > 0 ? (
            <StateBanner
              kind="error"
              title={`Too many attempts. Try again in ${lockoutSeconds}s`}
              description="Cooldown persists safely across app restarts."
            />
          ) : errorMsg ? (
            <StateBanner kind="error" title={errorMsg} />
          ) : null}

          <View style={styles.keypad}>
            {KEYPAD_ROWS.map((row, rowIdx) => (
              <View key={rowIdx} style={styles.keyRow}>
                {row.map((key) => {
                  const isBio = key === 'Bio';
                  const disabled =
                    busy || lockoutSeconds > 0 || (isBio && !biometricAvailable);
                  return (
                    <Pressable
                      key={key}
                      testID={`lock-key-${key.toLowerCase()}`}
                      accessibilityRole="button"
                      accessibilityLabel={
                        key === 'Bio'
                          ? 'Unlock with biometrics'
                          : key === 'Del'
                            ? 'Delete last digit'
                            : `Digit ${key}`
                      }
                      accessibilityState={{ disabled }}
                      disabled={disabled}
                      onPress={() => handleKeyPress(key)}
                      style={({ pressed }) => [
                        styles.keyButton,
                        {
                          minWidth: tokens.minTouchTargetDp,
                          minHeight: 58,
                          borderRadius: tokens.radius.lg,
                          backgroundColor: pressed
                            ? tokens.colors.primarySoft
                            : tokens.colors.surface,
                          borderColor: tokens.colors.border,
                          opacity: disabled ? 0.35 : 1,
                        },
                      ]}
                    >
                      {isBio ? (
                        <AppIcon name="fingerprint" size={24} color={tokens.colors.primary} />
                      ) : key === 'Del' ? (
                        <AppIcon name="arrowLeft" size={22} color={tokens.colors.textSecondary} />
                      ) : (
                        <Text
                          style={{
                            color: tokens.colors.textPrimary,
                            fontSize: 22,
                            fontWeight: '700',
                            fontVariant: ['tabular-nums'],
                          }}
                        >
                          {key}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>

          <View style={{ gap: tokens.spacing.xs }}>
            <AppButton
              testID="lock-unlock-button"
              title="Unlock Finzera"
              onPress={handleVerifyPin}
              loading={busy}
              disabled={pin.length < 4 || lockoutSeconds > 0}
              variant="primary"
              size="lg"
            />
            {onCancel ? (
              <AppButton title="Cancel" onPress={onCancel} variant="ghost" />
            ) : (
              <AppButton
                testID="lock-forgot-pin-btn"
                title="Forgot PIN?"
                onPress={() => setShowForgotSheet(true)}
                variant="ghost"
              />
            )}
          </View>
        </View>
      </SafeAreaView>

      <BottomSheetModal
        visible={showForgotSheet}
        title="Forgot Finzera PIN?"
        subtitle="Local-first PIN recovery policy (OD-009)"
        onClose={() => setShowForgotSheet(false)}
      >
        <View style={{ gap: tokens.spacing.mdCompact }}>
          <StateBanner
            kind="warning"
            title="PIN cannot be recovered via email or OTP"
            description="Because Finzera stores all financial records offline on your device without a cloud account, your App PIN is never uploaded and cannot be reset remotely."
          />
          {biometricAvailable ? (
            <AppButton
              title="Try Biometric Unlock Instead"
              leftIcon="fingerprint"
              variant="secondary"
              onPress={() => {
                setShowForgotSheet(false);
                handleBiometric().catch(() => undefined);
              }}
            />
          ) : null}
          <Text
            style={{
              color: tokens.colors.textSecondary,
              fontSize: tokens.typography.bodyMd.fontSize,
              lineHeight: 20,
            }}
          >
            If you have an encrypted `.fzbak` backup (which uses its own independent backup passphrase), you can erase local data to start fresh and restore from your backup in Data Management once Backup & Restore is enabled.
          </Text>
          <AppButton
            testID="forgot-pin-erase-trigger"
            title="Erase Local Data & Reset PIN"
            variant="destructive"
            onPress={() => {
              setWipeError(null);
              setWipeConfirmInput('');
              setShowWipeConfirm(true);
            }}
          />
        </View>
      </BottomSheetModal>

      <ConfirmationModal
        visible={showWipeConfirm}
        tone="danger"
        title="Erase All Local Data?"
        description="This permanently deletes local Finzera records and removes your App PIN lock. Your encrypted .fzbak backup passphrases remain unaffected."
        confirmLabel="Erase & Reset"
        loading={busy}
        onCancel={() => setShowWipeConfirm(false)}
        onConfirm={() => {
          handleConfirmLocalErase().catch(() => undefined);
        }}
        bulletWarnings={[
          'Type DELETE below in the Forgot PIN dialog before confirming.',
        ]}
      />

      {showWipeConfirm ? (
        <View style={styles.wipeOverlayInput}>
          <View
            style={{
              backgroundColor: tokens.colors.surface,
              padding: tokens.spacing.md,
              borderRadius: tokens.radius.lg,
              borderWidth: 1,
              borderColor: tokens.colors.error,
              width: '100%',
              maxWidth: 340,
            }}
          >
            <AppInput
              label="Type DELETE to confirm"
              value={wipeConfirmInput}
              onChangeText={setWipeConfirmInput}
              placeholder="DELETE"
              error={wipeError ?? undefined}
            />
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  topHeader: { alignItems: 'center', gap: 8, marginTop: 8 },
  emblemCircle: {
    width: 64,
    height: 64,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemImg: { width: '100%', height: '100%' },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginVertical: 12 },
  dot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  keypad: { gap: 10 },
  keyRow: { flexDirection: 'row', gap: 10 },
  keyButton: { flex: 1, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  wipeOverlayInput: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 10000,
  },
});
