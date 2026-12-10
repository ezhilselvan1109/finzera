import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { Logger } from '@core/logging/Logger';

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined';

export interface ScheduleLocalDateNotificationInput {
  readonly title: string;
  readonly body: string;
  readonly triggerAtDate: Date;
  readonly data?: Record<string, unknown>;
}

export interface ScheduleLocalDailyNotificationInput {
  readonly title: string;
  readonly body: string;
  readonly hour: number;
  readonly minute: number;
  readonly data?: Record<string, unknown>;
}

export interface LocalNotificationPort {
  ensureChannelAsync(): Promise<void>;
  getPermissionStatusAsync(): Promise<NotificationPermissionState>;
  requestPermissionAsync(): Promise<NotificationPermissionState>;
  cancelAllScheduledAsync(): Promise<void>;
  scheduleDateNotificationAsync(input: ScheduleLocalDateNotificationInput): Promise<string | null>;
  scheduleDailyNotificationAsync(input: ScheduleLocalDailyNotificationInput): Promise<string | null>;
}

export const FINZERA_ANDROID_CHANNEL_ID = 'finzera-local-reminders';

let handlerConfigured = false;

function configureForegroundHandler(): void {
  if (handlerConfigured) return;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerConfigured = true;
  } catch (error) {
    Logger.warn('Notifications', 'Unable to register foreground notification handler', {
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export class ExpoLocalNotificationAdapter implements LocalNotificationPort {
  async ensureChannelAsync(): Promise<void> {
    configureForegroundHandler();
    if (Platform.OS !== 'android') return;
    try {
      await Notifications.setNotificationChannelAsync(FINZERA_ANDROID_CHANNEL_ID, {
        name: 'Finzera Local Reminders',
        importance: Notifications.AndroidImportance.DEFAULT,
        vibrationPattern: [0, 200, 100, 200],
      });
    } catch (error) {
      Logger.warn('Notifications', 'Channel configuration failed safely', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async getPermissionStatusAsync(): Promise<NotificationPermissionState> {
    try {
      const res = await Notifications.getPermissionsAsync();
      if (res.granted || res.status === 'granted') return 'granted';
      if (res.status === 'denied') return 'denied';
      return 'undetermined';
    } catch {
      return 'denied';
    }
  }

  async requestPermissionAsync(): Promise<NotificationPermissionState> {
    try {
      await this.ensureChannelAsync();
      const res = await Notifications.requestPermissionsAsync();
      if (res.granted || res.status === 'granted') return 'granted';
      return 'denied';
    } catch {
      return 'denied';
    }
  }

  async cancelAllScheduledAsync(): Promise<void> {
    try {
      await Notifications.cancelAllScheduledNotificationsAsync();
    } catch (error) {
      Logger.warn('Notifications', 'Failed clearing prior local schedules', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async scheduleDateNotificationAsync(
    input: ScheduleLocalDateNotificationInput
  ): Promise<string | null> {
    try {
      await this.ensureChannelAsync();
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: input.title,
          body: input.body,
          data: input.data,
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: input.triggerAtDate,
          channelId: FINZERA_ANDROID_CHANNEL_ID,
        },
      });
      return id;
    } catch (error) {
      Logger.warn('Notifications', 'Date local notification scheduling skipped', {
        message: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }

  async scheduleDailyNotificationAsync(
    input: ScheduleLocalDailyNotificationInput
  ): Promise<string | null> {
    try {
      await this.ensureChannelAsync();
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: input.title,
          body: input.body,
          data: input.data,
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: input.hour,
          minute: input.minute,
          channelId: FINZERA_ANDROID_CHANNEL_ID,
        },
      });
      return id;
    } catch (error) {
      Logger.warn('Notifications', 'Daily local notification scheduling skipped', {
        message: error instanceof Error ? error.message : String(error),
      });
      return null;
    }
  }
}
