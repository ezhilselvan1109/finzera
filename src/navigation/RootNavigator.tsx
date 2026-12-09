import { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { getAppContainer } from '@app/container';
import { useSessionStore } from '@core/session/SessionStore';
import { syncFlagSecurePreference } from '@infra/security/FlagSecureService';
import { AppLockScreen } from '@features/security/screens/AppLockScreen';
import { SecurityAndPrivacyScreen } from '@features/security/screens/SecurityAndPrivacyScreen';
import { RecoveryDiagnosticsScreen } from '@features/settings/screens/RecoveryDiagnosticsScreen';
import { SettingsScreen } from '@features/settings/screens/SettingsScreen';
import { BottomSheetPortalProvider } from '@shared/components';
import { useAppTheme } from '@theme/theme';
import type { RootStackParamList } from './types';
import { WorkspaceShellScreen } from './WorkspaceShellScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { resolvedMode, tokens } = useAppTheme();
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
          initialRouteName="WorkspaceShell"
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: tokens.colors.background },
          }}
        >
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
        </Stack.Navigator>
      </BottomSheetPortalProvider>

      <AppLockScreen visible={isLocked} />
    </NavigationContainer>
  );
}
