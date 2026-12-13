import { Platform } from 'react-native';
import { getAppContainer, initializeAppContainer } from '@app/container';
import { Logger } from '@core/logging/Logger';
import { AUTO_BACKUP_WORKMANAGER_TASK } from '@features/backup/use-cases/AutoBackupScheduler';

function registerBackgroundBackupTask(): void {
  if (Platform.OS !== 'android') {
    return;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const TaskManager = require('expo-task-manager') as {
      isTaskDefined?: (name: string) => boolean;
      defineTask: (name: string, task: () => Promise<number>) => void;
    };
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const BackgroundTask = require('expo-background-task') as {
      BackgroundTaskResult?: { Success: number; Failed: number };
    };

    if (typeof TaskManager.defineTask !== 'function') {
      return;
    }
    if (TaskManager.isTaskDefined?.(AUTO_BACKUP_WORKMANAGER_TASK)) {
      return;
    }

    const successCode = BackgroundTask.BackgroundTaskResult?.Success ?? 1;
    const failCode = BackgroundTask.BackgroundTaskResult?.Failed ?? 2;

    TaskManager.defineTask(AUTO_BACKUP_WORKMANAGER_TASK, async () => {
      try {
        await initializeAppContainer();
        const container = getAppContainer();
        const res = await container.platform.autoBackupScheduler.evaluateAndRunIfDue();
        Logger.info('WorkManagerBackup', 'Background scheduled backup check finished.', {
          outcome: res.outcome,
        });
        return successCode;
      } catch (err) {
        Logger.warn('WorkManagerBackup', 'Background scheduled backup failed cleanly.', {
          reason: err instanceof Error ? err.message : 'unknown',
        });
        return failCode;
      }
    });
  } catch {
    // Safe fallback in environments where native TaskManager module is absent
  }
}

registerBackgroundBackupTask();
