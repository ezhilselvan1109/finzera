import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import { syncFlagSecurePreference } from '@infra/security/FlagSecureService';
import { AccountDetailsScreen } from '@features/accounts/screens/AccountDetailsScreen';
import { AccountsOverviewScreen } from '@features/accounts/screens/AccountsOverviewScreen';
import { AddEditAccountScreen } from '@features/accounts/screens/AddEditAccountScreen';
import { AddEditCategoryScreen } from '@features/categories/screens/AddEditCategoryScreen';
import { CategoriesScreen } from '@features/categories/screens/CategoriesScreen';
import { OnboardingBiometricScreen } from '@features/onboarding/screens/OnboardingBiometricScreen';
import { OnboardingPinSetupScreen } from '@features/onboarding/screens/OnboardingPinSetupScreen';
import { OnboardingProfileScreen } from '@features/onboarding/screens/OnboardingProfileScreen';
import { OnboardingWelcomeScreen } from '@features/onboarding/screens/OnboardingWelcomeScreen';
import { AppLockScreen } from '@features/security/screens/AppLockScreen';
import { SecurityAndPrivacyScreen } from '@features/security/screens/SecurityAndPrivacyScreen';
import { RecoveryDiagnosticsScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';
import { SettingsScreen } from '@features/settings/screens/SettingsScreen';
import { TagsScreen } from '@features/tags/screens/TagsScreen';
import { AddEditTransactionScreen } from '@features/transactions/screens/AddEditTransactionScreen';
import { CustomDateViewScreen } from '@features/transactions/screens/CustomDateViewScreen';
import { TransactionDetailsScreen } from '@features/transactions/screens/TransactionDetailsScreen';
import { BottomSheetPortalProvider } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { RootStackParamList } from './types';
import { WorkspaceShellScreen } from './WorkspaceShellScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { resolvedMode, tokens } = useAppTheme();
  const onboardingCompleted = useSessionStore((s) => s.onboardingCompleted);
  const isLocked = useSessionStore((s) => s.isLocked);
  const flagSecureEnabled = useSessionStore((s) => s.preferences.security.flagSecureEnabled);

  useEffect(() => {
    syncFlagSecurePreference(flagSecureEnabled).catch(() => undefined);
  }, [flagSecureEnabled]);

  useEffect(() => {
    try {
      getAppContainer()
        .securityUseCases.isAppLockEnabled()
        .then((enabled) => useSessionStore.getState().setPinConfigured(enabled))
        .catch(() => undefined);
    } catch {
      // Handled safely in unit tests that mount RootNavigator before container init.
    }
  }, []);

  return (
    <NavigationContainer>
      <StatusBar
        barStyle={resolvedMode === 'light' ? 'dark-content' : 'light-content'}
        backgroundColor={isLocked ? tokens.colors.background : tokens.colors.surface}
      />

      <BottomSheetPortalProvider disabled={isLocked}>
        <Stack.Navigator
          initialRouteName={onboardingCompleted ? 'WorkspaceShell' : 'OnboardingWelcome'}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: tokens.colors.background },
          }}
        >
          <Stack.Screen name="OnboardingWelcome" component={OnboardingWelcomeScreen} />
          <Stack.Screen name="OnboardingProfile" component={OnboardingProfileScreen} />
          <Stack.Screen name="OnboardingPinSetup" component={OnboardingPinSetupScreen} />
          <Stack.Screen name="OnboardingBiometric" component={OnboardingBiometricScreen} />
          <Stack.Screen name="WorkspaceShell" component={WorkspaceShellScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="SecurityAndPrivacy" component={SecurityAndPrivacyScreen} />
          <Stack.Screen name="RecoveryDiagnostics">
            {(props) => (
              <RecoveryDiagnosticsScreen
                errorMessage={props.route.params?.errorMessage}
                onBack={() => props.navigation.goBack()}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="AccountsOverview" component={AccountsOverviewScreen} />
          <Stack.Screen name="AccountDetails" component={AccountDetailsScreen} />
          <Stack.Screen name="AddEditAccount" component={AddEditAccountScreen} />
          <Stack.Screen name="Categories" component={CategoriesScreen} />
          <Stack.Screen name="AddEditCategory" component={AddEditCategoryScreen} />
          <Stack.Screen name="TagsManager" component={TagsScreen} />
          <Stack.Screen name="AddEditTransaction" component={AddEditTransactionScreen} />
          <Stack.Screen name="TransactionDetails" component={TransactionDetailsScreen} />
          <Stack.Screen name="CustomDateView" component={CustomDateViewScreen} />
        </Stack.Navigator>
      </BottomSheetPortalProvider>

      <AppLockScreen visible={isLocked} />
    </NavigationContainer>
  );
}
