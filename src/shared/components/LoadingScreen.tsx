import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '@theme/theme';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const splashBrandImage = require('../../../assets/splash-icon.png') as number;

export function LoadingScreen({
  message = 'Opening encrypted vault...',
}: {
  message?: string;
}) {
  const { tokens, herouiAdapter } = useAppTheme();

  return (
    <View
      testID="finzera-loading-screen"
      accessibilityLabel="Finzera is initializing"
      accessibilityLiveRegion="polite"
      style={[styles.container, { backgroundColor: tokens.colors.background }]}
    >
      <View
        style={[
          styles.logoBadge,
          {
            backgroundColor: '#FFFFFF',
            borderRadius: tokens.radius.xl,
            borderColor: tokens.colors.border,
          },
        ]}
      >
        <Image
          source={splashBrandImage}
          resizeMode="contain"
          style={styles.logoImage}
          accessibilityLabel="Finzera logo"
        />
      </View>

      <ActivityIndicator
        size="large"
        color={herouiAdapter.accentText}
        style={{ marginTop: tokens.spacing.lg }}
      />
      <Text
        style={{
          marginTop: tokens.spacing.mdCompact,
          color: tokens.colors.textSecondary,
          fontSize: tokens.typography.bodyMd.fontSize,
          textAlign: 'center',
        }}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoBadge: {
    width: 180,
    height: 112,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
});
