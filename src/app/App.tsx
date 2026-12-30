import '../global.css';
import { HeroUINativeProviderRaw } from 'heroui-native/provider-raw';
import React from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import './tasks/autoBackupBackgroundTask';
import { RootNavigator } from '@navigation/RootNavigator';
import { ErrorBoundary } from '@shared/components';
import { ThemeProvider } from '@theme/theme';
import { DatabaseProvider } from './providers/DatabaseProvider';

export default function App(): React.JSX.Element {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider initialMode="system">
          <HeroUINativeProviderRaw config={{ devInfo: { stylingPrinciples: false } }}>
            <ErrorBoundary>
              <DatabaseProvider>
                <RootNavigator />
              </DatabaseProvider>
            </ErrorBoundary>
          </HeroUINativeProviderRaw>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
