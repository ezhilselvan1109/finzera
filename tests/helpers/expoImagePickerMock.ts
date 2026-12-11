export const requestCameraPermissionsAsync = jest.fn(async () => ({
  status: 'granted' as const,
  granted: true,
}));

export const requestMediaLibraryPermissionsAsync = jest.fn(async () => ({
  status: 'granted' as const,
  granted: true,
}));

export const launchCameraAsync = jest.fn(async () => ({
  canceled: true,
  assets: null,
}));

export const launchImageLibraryAsync = jest.fn(async () => ({
  canceled: true,
  assets: null,
}));
