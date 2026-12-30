/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  moduleNameMapper: {
    '^@app/(.*)$': '<rootDir>/src/app/$1',
    '^@core/(.*)$': '<rootDir>/src/core/$1',
    '^@database/(.*)$': '<rootDir>/src/database/$1',
    '^@infra/(.*)$': '<rootDir>/src/infrastructure/$1',
    '^@features/(.*)$': '<rootDir>/src/features/$1',
    '^@shared/(.*)$': '<rootDir>/src/shared/$1',
    '^@theme/(.*)$': '<rootDir>/src/theme/$1',
    '^@navigation/(.*)$': '<rootDir>/src/navigation/$1',
    '^expo-network$': '<rootDir>/tests/helpers/expoNetworkMock.ts',
    '^expo-notifications$': '<rootDir>/tests/helpers/expoNotificationsMock.ts',
    '^expo-image-picker$': '<rootDir>/tests/helpers/expoImagePickerMock.ts',
    '^expo-document-picker$': '<rootDir>/tests/helpers/expoDocumentPickerMock.ts',
    '^expo-print$': '<rootDir>/tests/helpers/expoPrintMock.ts',
    '^expo-sharing$': '<rootDir>/tests/helpers/expoSharingMock.ts',
    '^heroui-native$': '<rootDir>/tests/helpers/herouiNativeMock.tsx',
    '^heroui-native/provider-raw$': '<rootDir>/tests/helpers/herouiNativeMock.tsx',
    '^uniwind$': '<rootDir>/tests/helpers/uniwindMock.ts',
    '^react-native-reanimated$': '<rootDir>/tests/helpers/reanimatedMock.ts',
    '^react-native-worklets$': '<rootDir>/tests/helpers/workletsMock.ts',
    '^react-native-gesture-handler$': '<rootDir>/tests/helpers/gestureHandlerMock.tsx',
    '\\.css$': '<rootDir>/tests/helpers/styleMock.ts',
    '\\.(png|jpg|jpeg|gif|webp|svg)$': '<rootDir>/tests/helpers/assetMock.ts',
  },
  transform: {
    '^.+\\.tsx?$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.json',
      },
    ],
  },
};
