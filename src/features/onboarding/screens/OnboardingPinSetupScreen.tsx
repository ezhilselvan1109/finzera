import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  GradientHeader,
  ListCard,
  PageSurface,
  SegmentedControl,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'OnboardingPinSetup'>;

const KEYPAD_ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'DEL'],
] as const;

export function OnboardingPinSetupScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { displayName, currencyCode } = route.params;
  const isPinAlreadyConfigured = useSessionStore((s) => s.isPinConfigured);

  const [pinLength, setPinLength] = useState<4 | 6>(4);
  const [step, setStep] = useState<'CREATE' | 'CONFIRM'>('CREATE');
  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    getAppContainer()
      .securityUseCases.isAppLockEnabled()
      .then((enabled) => useSessionStore.getState().setPinConfigured(enabled))
      .catch(() => undefined);
  }, []);

  const activePin = step === 'CREATE' ? firstPin : confirmPin;

  const finishAndEnterWorkspace = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      await getAppContainer().ledger.completeOnboardingUseCase.completeOnboarding({
        displayName,
        reportingCurrencyCode: currencyCode,
      });
      navigation.reset({
        index: 0,
        routes: [{ name: 'WorkspaceShell' }],
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to complete onboarding.');
      setBusy(false);
    }
  };

  const handleDigitPress = async (digit: string) => {
    if (busy) return;
    setErrorMessage(null);
    if (step === 'CREATE') {
      if (firstPin.length >= pinLength) return;
      const next = firstPin + digit;
      setFirstPin(next);
      if (next.length === pinLength) {
        setStep('CONFIRM');
      }
      return;
    }

    if (confirmPin.length >= pinLength) return;
    const nextConfirm = confirmPin + digit;
    setConfirmPin(nextConfirm);
    if (nextConfirm.length === pinLength) {
      if (nextConfirm !== firstPin) {
        setErrorMessage("PINs didn't match. Try again.");
        setFirstPin('');
        setConfirmPin('');
        setStep('CREATE');
        return;
      }

      setBusy(true);
      try {
        const container = getAppContainer();
        await container.securityUseCases.setupOrChangePin(nextConfirm);
        const cap = await container.securityUseCases.getBiometricCapability();
        if (cap.available) {
          setBusy(false);
          navigation.navigate('OnboardingBiometric', {
            displayName,
            currencyCode,
          });
          return;
        }
        await finishAndEnterWorkspace();
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Unable to save PIN.');
        setFirstPin('');
        setConfirmPin('');
        setStep('CREATE');
        setBusy(false);
      }
    }
  };

  const handleBackspace = () => {
    if (busy) return;
    setErrorMessage(null);
    if (step === 'CREATE') {
      setFirstPin((prev) => prev.slice(0, -1));
    } else if (confirmPin.length > 0) {
      setConfirmPin((prev) => prev.slice(0, -1));
    } else {
      setStep('CREATE');
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Protect Finzera with a PIN"
        subtitle="Optional 4–6 digit offline App Lock"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface safeBottom>
        <StateBanner
          kind="warning"
          title="Forgotten PIN notice"
          description="Finzera is 100% offline. A forgotten App PIN cannot be recovered via email or OTP; your encrypted .fzbak backup passphrase remains independent."
        />

        {isPinAlreadyConfigured ? (
          <StateBanner
            kind="info"
            title="Existing PIN detected"
            description="A local App Lock PIN was already configured on this device. You can finish setup now without resetting it."
            actionLabel="Keep Existing PIN & Finish"
            onAction={finishAndEnterWorkspace}
          />
        ) : null}

        {errorMessage ? (
          <StateBanner kind="error" title="PIN Setup" description={errorMessage} />
        ) : null}

        <ListCard>
          <View style={styles.centerCol}>
            <View
              style={[
                styles.lockBadge,
                { backgroundColor: tokens.colors.primarySoft, borderRadius: tokens.radius.pill },
              ]}
            >
              <AppIcon name="lock" size={24} color={tokens.colors.primary} />
            </View>

            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingMd.fontSize,
                fontWeight: '700',
              }}
            >
              {step === 'CREATE' ? `Create a ${pinLength}-Digit PIN` : 'Confirm Your PIN'}
            </Text>

            <SegmentedControl
              testID="onboarding-pin-length-control"
              value={String(pinLength)}
              disabled={busy || isPinAlreadyConfigured}
              onChange={(val) => {
                setPinLength(val === '6' ? 6 : 4);
                setFirstPin('');
                setConfirmPin('');
                setStep('CREATE');
                setErrorMessage(null);
              }}
              options={[
                { value: '4', label: '4 Digits' },
                { value: '6', label: '6 Digits' },
              ]}
            />

            <View
              accessible
              accessibilityLabel={`${activePin.length} of ${pinLength} digits entered`}
              style={styles.dotsRow}
            >
              {Array.from({ length: pinLength }).map((_, idx) => {
                const filled = idx < activePin.length;
                return (
                  <View
                    key={idx}
                    style={[
                      styles.dot,
                      {
                        borderColor: filled ? tokens.colors.primary : tokens.colors.border,
                        backgroundColor: filled ? tokens.colors.primary : 'transparent',
                      },
                    ]}
                  />
                );
              })}
            </View>

            {!isPinAlreadyConfigured ? (
              <View style={styles.keypad}>
                {KEYPAD_ROWS.map((row, rowIdx) => (
                  <View key={rowIdx} style={styles.keypadRow}>
                    {row.map((cell) => {
                      if (cell === '') {
                        return <View key="spacer" style={styles.keySpacer} />;
                      }
                      const isDel = cell === 'DEL';
                      return (
                        <Pressable
                          key={cell}
                          testID={isDel ? 'onboarding-pin-del' : `onboarding-pin-key-${cell}`}
                          disabled={busy}
                          accessibilityRole="button"
                          accessibilityLabel={isDel ? 'Backspace' : `Digit ${cell}`}
                          onPress={() =>
                            isDel ? handleBackspace() : handleDigitPress(cell)
                          }
                          style={({ pressed }) => [
                            styles.keyBtn,
                            {
                              minHeight: tokens.minTouchTargetDp,
                              borderRadius: tokens.radius.pill,
                              backgroundColor: pressed
                                ? tokens.colors.primarySoft
                                : tokens.colors.surfaceAlt,
                              borderColor: tokens.colors.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: tokens.colors.textPrimary,
                              fontSize: isDel
                                ? tokens.typography.labelMd.fontSize
                                : tokens.typography.headingLg.fontSize,
                              fontWeight: '700',
                            }}
                          >
                            {isDel ? 'Del' : cell}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </ListCard>

        {!isPinAlreadyConfigured ? (
          <AppButton
            testID="onboarding-skip-pin-btn"
            title="Skip for now"
            variant="ghost"
            loading={busy}
            onPress={finishAndEnterWorkspace}
          />
        ) : null}
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerCol: { alignItems: 'center', gap: 14 },
  lockBadge: {
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 6,
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 999,
    borderWidth: 2,
  },
  keypad: {
    width: '100%',
    maxWidth: 280,
    gap: 10,
    marginTop: 4,
  },
  keypadRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  keySpacer: {
    flex: 1,
    minHeight: 52,
  },
  keyBtn: {
    flex: 1,
    minHeight: 54,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
