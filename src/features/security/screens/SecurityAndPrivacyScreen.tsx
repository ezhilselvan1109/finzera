import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { z } from 'zod';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { BiometricCapability } from '@infra/security/BiometricAuthService';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppInput,
  AppSwitch,
  BottomSheetModal,
  ConfirmationModal,
  GradientHeader,
  KeyValueRow,
  ListCard,
  PageSurface,
  SectionHeader,
  SelectDropdown,
  SettingsRow,
  StateBanner,
} from '@shared/components';
import { useControlledForm } from '@shared/hooks/useControlledForm';
import { useAppTheme } from '@theme/theme';
import type { SecurityEventRecord } from '../use-cases/SecurityAndSettingsUseCases';

type Props = NativeStackScreenProps<RootStackParamList, 'SecurityAndPrivacy'>;

const AUTO_LOCK_OPTIONS = [
  { value: '0', label: 'Immediately (on background)', description: 'Locks as soon as you leave Finzera' },
  { value: '30', label: '30 seconds', description: 'Brief grace window for switching apps' },
  { value: '60', label: '1 minute', description: 'Locks after 60 seconds away' },
  { value: '300', label: '5 minutes', description: 'Extended grace period' },
] as const;

const pinSetupSchema = z
  .object({
    currentPin: z.string().optional(),
    newPin: z.string().trim().regex(/^\d{4,6}$/, 'App PIN must be 4 to 6 numeric digits.'),
    confirmPin: z.string().trim(),
  })
  .refine((v) => v.newPin === v.confirmPin, {
    message: 'Confirmation PIN does not match.',
    path: ['confirmPin'],
  });

export function SecurityAndPrivacyScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const isPinConfigured = useSessionStore((s) => s.isPinConfigured);
  const securityPrefs = useSessionStore((s) => s.preferences.security);

  const [bioCap, setBioCap] = useState<BiometricCapability>({
    hasHardware: false,
    isEnrolled: false,
    available: false,
  });
  const [recentEvents, setRecentEvents] = useState<SecurityEventRecord[]>([]);
  const [statusBanner, setStatusBanner] = useState<{
    kind: 'success' | 'error' | 'warning';
    title: string;
    description?: string;
  } | null>(null);

  const [pinSheetMode, setPinSheetMode] = useState<'setup' | 'change' | 'disable' | null>(null);
  const [disableCurrentPin, setDisableCurrentPin] = useState('');
  const [disableError, setDisableError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showWipeSheet, setShowWipeSheet] = useState(false);
  const [showWipeConfirm, setShowWipeConfirm] = useState(false);
  const [wipePhrase, setWipePhrase] = useState('');
  const [wipeError, setWipeError] = useState<string | null>(null);

  const pinForm = useControlledForm(
    { currentPin: '', newPin: '', confirmPin: '' },
    pinSetupSchema
  );

  const loadSecurityStatus = useCallback(async () => {
    try {
      const container = getAppContainer();
      const [pinSet, cap, events] = await Promise.all([
        container.securityUseCases.isAppLockEnabled(),
        container.securityUseCases.getBiometricCapability(),
        container.securityUseCases.listRecentSecurityEvents(10),
      ]);
      useSessionStore.getState().setPinConfigured(pinSet);
      setBioCap(cap);
      setRecentEvents(events);
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: 'Unable to read security status',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }, []);

  useEffect(() => {
    loadSecurityStatus().catch(() => undefined);
  }, [loadSecurityStatus]);

  const handleToggleBiometric = async (next: boolean) => {
    setStatusBanner(null);
    try {
      await getAppContainer().securityUseCases.updateSecurityPreferences({
        biometricEnabled: next,
      });
      await loadSecurityStatus();
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Unable to update biometric setting.',
      });
    }
  };

  const handleAutoLockChange = async (secondsStr: string) => {
    setStatusBanner(null);
    try {
      await getAppContainer().securityUseCases.updateSecurityPreferences({
        autoLockSeconds: Number(secondsStr),
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Unable to save auto-lock timeout.',
      });
    }
  };

  const handleToggleHideBalances = async (next: boolean) => {
    setStatusBanner(null);
    try {
      await getAppContainer().securityUseCases.updateSecurityPreferences({
        hideBalances: next,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Unable to save Hide Balances setting.',
      });
    }
  };

  const handleToggleFlagSecure = async (next: boolean) => {
    setStatusBanner(null);
    try {
      await getAppContainer().securityUseCases.updateSecurityPreferences({
        flagSecureEnabled: next,
      });
    } catch (err) {
      setStatusBanner({
        kind: 'error',
        title: err instanceof Error ? err.message : 'Unable to update App Switcher Privacy.',
      });
    }
  };

  const handleSubmitPinForm = async () => {
    const validated = pinForm.validateAll();
    if (!validated) return;
    if (pinSheetMode === 'change' && !validated.currentPin?.trim()) {
      pinForm.setErrors({ currentPin: 'Enter your current PIN first.' });
      return;
    }

    pinForm.setSubmitting(true);
    pinForm.setSubmitError(null);
    try {
      await getAppContainer().securityUseCases.setupOrChangePin(
        validated.newPin,
        pinSheetMode === 'change' ? validated.currentPin : undefined
      );
      setPinSheetMode(null);
      pinForm.resetForm({ currentPin: '', newPin: '', confirmPin: '' });
      setStatusBanner({
        kind: 'success',
        title: pinSheetMode === 'change' ? 'App PIN updated cleanly.' : 'App PIN enabled.',
      });
      await loadSecurityStatus();
    } catch (err) {
      pinForm.setSubmitError(err instanceof Error ? err.message : 'Unable to save PIN.');
    } finally {
      pinForm.setSubmitting(false);
    }
  };

  const handleDisablePin = async () => {
    if (!disableCurrentPin.trim()) {
      setDisableError('Enter your current PIN to disable App Lock.');
      return;
    }
    setBusy(true);
    setDisableError(null);
    try {
      await getAppContainer().securityUseCases.disableAppLock(disableCurrentPin);
      setPinSheetMode(null);
      setDisableCurrentPin('');
      setStatusBanner({ kind: 'success', title: 'App PIN lock disabled.' });
      await loadSecurityStatus();
    } catch (err) {
      setDisableError(err instanceof Error ? err.message : 'Incorrect current PIN.');
    } finally {
      setBusy(false);
    }
  };

  const handleEraseAll = async () => {
    setBusy(true);
    setWipeError(null);
    try {
      await getAppContainer().securityUseCases.eraseLocalDataAndReset(wipePhrase);
      setShowWipeConfirm(false);
      setShowWipeSheet(false);
      setWipePhrase('');
      setStatusBanner({ kind: 'success', title: 'Local data erased and App Lock reset.' });
      await loadSecurityStatus();
    } catch (err) {
      setShowWipeConfirm(false);
      setWipeError(err instanceof Error ? err.message : 'Unable to erase local data.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: tokens.colors.background }}>
      <GradientHeader
        title="Security & Privacy"
        subtitle="SQLCipher AES-256 · Hardware Keystore custody"
        includeTopSafeArea
        onBack={() => navigation.goBack()}
      />

      <PageSurface keyboardAware safeBottom>
        {statusBanner ? (
          <StateBanner
            kind={statusBanner.kind}
            title={statusBanner.title}
            description={statusBanner.description}
          />
        ) : null}

        <StateBanner
          kind="warning"
          title="Forgotten PIN notice"
          description="Finzera is 100% offline. A forgotten App PIN cannot be recovered via email or OTP; your encrypted .fzbak backup passphrase remains independent."
        />

        <SectionHeader title="App Lock & Authentication" />
        <ListCard>
          <View style={{ gap: tokens.spacing.sm }}>
            <SettingsRow
              icon="lock"
              title={isPinConfigured ? 'Change App PIN' : 'Set Up App PIN'}
              subtitle={
                isPinConfigured
                  ? '4–6 digit PIN protected with 600,000 PBKDF2 iterations'
                  : 'Protect launch and foreground resume with a local PIN'
              }
              badgeText={isPinConfigured ? 'Active' : 'Off'}
              badgeTone={isPinConfigured ? 'success' : 'neutral'}
              testID="security-pin-row"
              onPress={() => {
                pinForm.resetForm({ currentPin: '', newPin: '', confirmPin: '' });
                setPinSheetMode(isPinConfigured ? 'change' : 'setup');
              }}
            />

            {isPinConfigured ? (
              <SettingsRow
                icon="close"
                title="Disable App PIN"
                subtitle="Requires your current PIN before unlocking permanently"
                testID="security-disable-pin-row"
                onPress={() => {
                  setDisableCurrentPin('');
                  setDisableError(null);
                  setPinSheetMode('disable');
                }}
              />
            ) : null}

            <AppSwitch
              testID="security-biometric-switch"
              label="Biometric Unlock"
              description={
                !isPinConfigured
                  ? 'Set up an App PIN first to enable biometric unlock'
                  : !bioCap.available
                    ? 'No enrolled biometrics detected on this Android device'
                    : 'Use Android Fingerprint or Face Unlock with App PIN fallback'
              }
              value={securityPrefs.biometricEnabled && isPinConfigured}
              disabled={!isPinConfigured || !bioCap.available}
              onValueChange={(v) => {
                handleToggleBiometric(v).catch(() => undefined);
              }}
            />

            <SelectDropdown
              testID="security-autolock-select"
              label="Auto-Lock Timeout"
              value={String(securityPrefs.autoLockSeconds)}
              options={AUTO_LOCK_OPTIONS}
              disabled={!isPinConfigured}
              onSelect={(v) => {
                handleAutoLockChange(v).catch(() => undefined);
              }}
            />
          </View>
        </ListCard>

        <SectionHeader title="Screen & Balance Privacy" />
        <ListCard>
          <View style={{ gap: tokens.spacing.xs }}>
            <AppSwitch
              testID="security-hide-balances-switch"
              label="Hide Balances"
              description="Masks monetary amounts with •••••• without modifying stored values"
              value={securityPrefs.hideBalances}
              onValueChange={(v) => {
                handleToggleHideBalances(v).catch(() => undefined);
              }}
            />
            <AppSwitch
              testID="security-flag-secure-switch"
              label="App Switcher Privacy (FLAG_SECURE)"
              description="Blocks screenshots, screen recording, and Recent Apps preview snapshots"
              value={securityPrefs.flagSecureEnabled}
              onValueChange={(v) => {
                handleToggleFlagSecure(v).catch(() => undefined);
              }}
            />
          </View>
        </ListCard>

        <SectionHeader title="Recent Security Events" />
        <ListCard>
          {recentEvents.length === 0 ? (
            <Text style={{ color: tokens.colors.textMuted, fontSize: tokens.typography.bodyMd.fontSize }}>
              No security events recorded yet.
            </Text>
          ) : (
            <View style={{ gap: 6 }}>
              {recentEvents.slice(0, 5).map((ev) => (
                <KeyValueRow
                  key={ev.id}
                  label={ev.eventType}
                  value={ev.occurredAtUtc.slice(0, 19).replace('T', ' ')}
                />
              ))}
            </View>
          )}
        </ListCard>

        <SettingsRow
          icon="shield"
          title="View Full Security Activity Log"
          subtitle="Filter authentication, backup, restore, and data portability events"
          testID="security-full-log-row"
          onPress={() => navigation.navigate('SecurityActivityLog')}
        />

        <SectionHeader title="Danger Zone" />
        <SettingsRow
          icon="trash"
          title="Erase All Local Data"
          subtitle="Wipes local SQLCipher data and clears App PIN lock"
          danger
          testID="security-wipe-row"
          onPress={() => {
            setWipePhrase('');
            setWipeError(null);
            setShowWipeSheet(true);
          }}
        />
      </PageSurface>

      <BottomSheetModal
        visible={pinSheetMode === 'setup' || pinSheetMode === 'change'}
        title={pinSheetMode === 'change' ? 'Change App PIN' : 'Set Up App PIN'}
        subtitle="Use 4 to 6 numeric digits. Backup passphrases stay independent (OD-009)."
        onClose={() => setPinSheetMode(null)}
      >
        <View style={{ gap: tokens.spacing.mdCompact }}>
          {pinForm.submitError ? <StateBanner kind="error" title={pinForm.submitError} /> : null}
          {pinSheetMode === 'change' ? (
            <AppInput
              testID="pin-current-input"
              label="Current PIN"
              value={pinForm.values.currentPin ?? ''}
              onChangeText={(t) => pinForm.setField('currentPin', t)}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
              error={pinForm.errors.currentPin}
              required
            />
          ) : null}
          <AppInput
            testID="pin-new-input"
            label="New PIN (4–6 digits)"
            value={pinForm.values.newPin}
            onChangeText={(t) => pinForm.setField('newPin', t)}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            error={pinForm.errors.newPin}
            required
          />
          <AppInput
            testID="pin-confirm-input"
            label="Confirm New PIN"
            value={pinForm.values.confirmPin}
            onChangeText={(t) => pinForm.setField('confirmPin', t)}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            error={pinForm.errors.confirmPin}
            required
          />
          <AppButton
            testID="pin-save-btn"
            title={pinSheetMode === 'change' ? 'Update PIN' : 'Save PIN'}
            loading={pinForm.submitting}
            onPress={() => {
              handleSubmitPinForm().catch(() => undefined);
            }}
          />
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={pinSheetMode === 'disable'}
        title="Disable App PIN"
        subtitle="Verify your current PIN to turn off App Lock."
        onClose={() => setPinSheetMode(null)}
      >
        <View style={{ gap: tokens.spacing.mdCompact }}>
          <AppInput
            testID="pin-disable-input"
            label="Current PIN"
            value={disableCurrentPin}
            onChangeText={setDisableCurrentPin}
            keyboardType="number-pad"
            maxLength={6}
            secureTextEntry
            error={disableError ?? undefined}
            required
          />
          <AppButton
            testID="pin-disable-confirm-btn"
            title="Turn Off App PIN"
            variant="destructive"
            loading={busy}
            onPress={() => {
              handleDisablePin().catch(() => undefined);
            }}
          />
        </View>
      </BottomSheetModal>

      <BottomSheetModal
        visible={showWipeSheet}
        title="Erase All Local Data"
        subtitle="Type DELETE to permanently wipe local data and reset App Lock."
        onClose={() => setShowWipeSheet(false)}
      >
        <View style={{ gap: tokens.spacing.mdCompact }}>
          <StateBanner
            kind="warning"
            title="This action cannot be undone without a .fzbak backup"
            description="All local settings, PIN records, and ledger tables will be cleared."
          />
          <AppInput
            testID="wipe-confirm-input"
            label="Confirmation Text"
            placeholder="DELETE"
            value={wipePhrase}
            onChangeText={setWipePhrase}
            error={wipeError ?? undefined}
            required
          />
          <AppButton
            testID="wipe-proceed-btn"
            title="Continue to Erase"
            variant="destructive"
            disabled={wipePhrase.trim().toUpperCase() !== 'DELETE'}
            onPress={() => setShowWipeConfirm(true)}
          />
        </View>
      </BottomSheetModal>

      <ConfirmationModal
        visible={showWipeConfirm}
        tone="danger"
        title="Confirm Complete Local Erase?"
        description="Your local SQLCipher vault and App Lock PIN will be erased immediately."
        confirmLabel="Erase All Data"
        loading={busy}
        onCancel={() => setShowWipeConfirm(false)}
        onConfirm={() => {
          handleEraseAll().catch(() => undefined);
        }}
      />
    </View>
  );
}
