import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAppContainer } from '@app/container';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  GradientHeader,
  ListCard,
  PageSurface,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'OnboardingBiometric'>;

export function OnboardingBiometricScreen({ navigation, route }: Props) {
  const { tokens } = useAppTheme();
  const { displayName, currencyCode } = route.params;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const completeAndEnterWorkspace = async () => {
    await getAppContainer().ledger.completeOnboardingUseCase.completeOnboarding({
      displayName,
      reportingCurrencyCode: currencyCode,
    });
    navigation.reset({
      index: 0,
      routes: [{ name: 'WorkspaceShell' }],
    });
  };

  const handleEnableBiometrics = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const container = getAppContainer();
      const auth = await container.platform.biometricService.authenticate(
        'Confirm biometrics to enable Finzera unlock'
      );
      if (!auth.success) {
        setNotice(
          `${auth.reason ?? 'Biometric verification was cancelled.'} You can enable biometrics later in Security & Privacy.`
        );
        setBusy(false);
        return;
      }
      await container.securityUseCases.updateSecurityPreferences({ biometricEnabled: true });
      await completeAndEnterWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setNotice(
        msg
          ? `${msg} You can enable biometrics later in Security & Privacy.`
          : 'You can enable biometrics later in Security & Privacy.'
      );
      setBusy(false);
    }
  };

  const handleSkip = async () => {
    setBusy(true);
    setNotice(null);
    try {
      await completeAndEnterWorkspace();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to finish setup.');
      setBusy(false);
    }
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <GradientHeader
        title="Enable Biometric Unlock"
        subtitle="Quick fingerprint or face unlock alongside your PIN"
        onBack={() => navigation.goBack()}
        includeTopSafeArea
      />

      <PageSurface safeBottom>
        {notice ? (
          <StateBanner kind="warning" title="Biometric Unlock" description={notice} />
        ) : null}

        <ListCard>
          <View style={styles.centerBox}>
            <View
              style={[
                styles.badge,
                { backgroundColor: tokens.colors.primarySoft, borderRadius: tokens.radius.pill },
              ]}
            >
              <AppIcon name="fingerprint" size={40} color={tokens.colors.primary} />
            </View>

            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingLg.fontSize,
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              Unlock Finzera Faster
            </Text>

            <Text
              style={{
                color: tokens.colors.textSecondary,
                fontSize: tokens.typography.bodyMd.fontSize,
                textAlign: 'center',
                lineHeight: 20,
              }}
            >
              Use your enrolled Android fingerprint or face sensor for quick unlock. Your App PIN remains active as your offline fallback.
            </Text>
          </View>
        </ListCard>

        <View style={styles.actions}>
          <AppButton
            testID="onboarding-enable-biometric-btn"
            title="Enable Biometric Unlock"
            loading={busy}
            onPress={handleEnableBiometrics}
          />
          <AppButton
            testID="onboarding-skip-biometric-btn"
            title="Skip for now"
            variant="ghost"
            disabled={busy}
            onPress={handleSkip}
          />
        </View>
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerBox: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  badge: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    gap: 10,
  },
});
