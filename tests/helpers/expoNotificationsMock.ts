export const SchedulableTriggerInputTypes = {
  DATE: 'date',
  DAILY: 'daily',
  WEEKLY: 'weekly',
  MONTHLY: 'monthly',
  YEARLY: 'yearly',
  TIME_INTERVAL: 'timeInterval',
  CALENDAR: 'calendar',
} as const;

export const AndroidImportance = {
  DEFAULT: 3,
  HIGH: 4,
  LOW: 2,
  MIN: 1,
  MAX: 5,
} as const;

export const setNotificationHandler = jest.fn();
export const setNotificationChannelAsync = jest.fn().mockResolvedValue(null);
export const getPermissionsAsync = jest.fn().mockResolvedValue({ status: 'granted', granted: true });
export const requestPermissionsAsync = jest.fn().mockResolvedValue({ status: 'granted', granted: true });
export const scheduleNotificationAsync = jest.fn().mockResolvedValue('notif_mock_id');
export const cancelAllScheduledNotificationsAsync = jest.fn().mockResolvedValue(undefined);
export const getAllScheduledNotificationsAsync = jest.fn().mockResolvedValue([]);
