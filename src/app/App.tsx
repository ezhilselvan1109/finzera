import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import './tasks/autoBackupBackgroundTask';
import { RootNavigator } from '@navigation/RootNavigator';
import { ErrorBoundary } from '@shared/components';
import { ThemeProvider } from '@theme/theme';
import { DatabaseProvider } from './providers/DatabaseProvider';

export default function App(): React.JSX.Element {
  return (
    <SafeAreaProvider>
      <ThemeProvider initialMode="system">
        <ErrorBoundary>
          <DatabaseProvider>
            <RootNavigator />
          </DatabaseProvider>
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
