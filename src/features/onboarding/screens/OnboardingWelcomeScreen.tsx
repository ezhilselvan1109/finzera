import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@navigation/types';
import {
  AppButton,
  AppIcon,
  type AppIconName,
  ListCard,
  PageSurface,
  StateBanner,
} from '@shared/components';
import { useAppTheme } from '@theme/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'OnboardingWelcome'>;

// eslint-disable-next-line @typescript-eslint/no-require-imports
const pinEmblem = require('../../../../assets/adaptive-icon.png') as number;

interface ValueSlide {
  readonly icon: AppIconName;
  readonly title: string;
  readonly description: string;
}

const SLIDES: ReadonlyArray<ValueSlide> = [
  {
    icon: 'shield',
    title: 'Track Offline & Private',
    description:
      'Every account, card, and transaction lives strictly in local AES-256 SQLCipher storage with zero mandatory cloud accounts.',
  },
  {
    icon: 'wallet',
    title: 'Smart Accounts, Categories & Tags',
    description:
      'Organize bank accounts, wallets, credit cards, multi-level categories, and cross-cutting tags with integer minor-unit precision.',
  },
  {
    icon: 'database',
    title: 'Encrypted Portability Ready',
    description:
      'Your local ledger stays portable via client-side encrypted .fzbak backup workflows arriving in PHASE-08.',
  },
];

export function OnboardingWelcomeScreen({ navigation }: Props) {
  const { tokens } = useAppTheme();
  const [slideIndex, setSlideIndex] = useState(0);
  const [restoreHintOpen, setRestoreHintOpen] = useState(false);

  const currentSlide = SLIDES[slideIndex] ?? SLIDES[0];

  const handlePrimaryAction = () => {
    if (slideIndex < SLIDES.length - 1) {
      setSlideIndex((prev) => prev + 1);
      return;
    }
    navigation.navigate('OnboardingProfile');
  };

  return (
    <View style={[styles.flex, { backgroundColor: tokens.colors.background }]}>
      <PageSurface overlapHeader={false} safeBottom>
        <View style={styles.topRow}>
          <View style={styles.brandRow}>
            <Image
              source={pinEmblem}
              resizeMode="contain"
              accessibilityLabel="Finzera emblem"
              style={styles.logo}
            />
            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingXl.fontSize,
                fontWeight: '700',
              }}
            >
              Finzera
            </Text>
          </View>

          <AppButton
            testID="onboarding-skip-welcome-btn"
            title="Skip"
            variant="ghost"
            onPress={() => navigation.navigate('OnboardingProfile')}
          />
        </View>

        <ListCard>
          <View
            accessible
            accessibilityLabel={`Step ${slideIndex + 1} of ${SLIDES.length}: ${currentSlide.title}`}
            style={styles.slideCard}
          >
            <View
              style={[
                styles.heroBadge,
                {
                  backgroundColor: tokens.colors.primarySoft,
                  borderRadius: tokens.radius.xl,
                },
              ]}
            >
              <AppIcon name={currentSlide.icon} size={40} color={tokens.colors.primary} />
            </View>

            <Text
              style={{
                color: tokens.colors.textPrimary,
                fontSize: tokens.typography.headingXl.fontSize,
                fontWeight: '700',
                textAlign: 'center',
              }}
            >
              {currentSlide.title}
            </Text>

            <Text
              style={{
                color: tokens.colors.textSecondary,
                fontSize: tokens.typography.bodyLg.fontSize,
                textAlign: 'center',
                lineHeight: 22,
              }}
            >
              {currentSlide.description}
            </Text>

            <View style={styles.dotsRow}>
              {SLIDES.map((s, idx) => {
                const active = idx === slideIndex;
                return (
                  <Pressable
                    key={s.title}
                    accessibilityRole="button"
                    accessibilityLabel={`Slide ${idx + 1} of ${SLIDES.length}`}
                    onPress={() => setSlideIndex(idx)}
                    style={styles.dotHit}
                  >
                    <View
                      style={[
                        styles.dot,
                        {
                          width: active ? 22 : 8,
                          backgroundColor: active ? tokens.colors.primary : tokens.colors.border,
                        },
                      ]}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>
        </ListCard>

        {restoreHintOpen ? (
          <StateBanner
            kind="info"
            title="Backup Restore Entry Point"
            description="Encrypted .fzbak & Google Drive restore workflows activate in PHASE-08. You can inspect vault health now in Vault Diagnostics."
            actionLabel="Open Diagnostics"
            onAction={() => navigation.navigate('RecoveryDiagnostics', { errorMessage: null })}
          />
        ) : null}

        <View style={styles.ctaStack}>
          <AppButton
            testID="onboarding-get-started-btn"
            title={slideIndex < SLIDES.length - 1 ? 'Next' : 'Get Started'}
            onPress={handlePrimaryAction}
          />
          <AppButton
            testID="onboarding-restore-shortcut-btn"
            title="Restore Existing Backup"
            variant="secondary"
            onPress={() => setRestoreHintOpen(true)}
          />
        </View>
      </PageSurface>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 20,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 40,
    height: 40,
    borderRadius: 10,
  },
  slideCard: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
  },
  heroBadge: {
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  dotHit: {
    minWidth: 32,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    height: 8,
    borderRadius: 999,
  },
  ctaStack: {
    gap: 10,
    marginTop: 8,
  },
});
