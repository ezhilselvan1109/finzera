export interface GoogleOAuthClientConfig {
  readonly clientId: string | null;
  readonly isConfigured: boolean;
  readonly maskedPreview: string;
}

const GOOGLE_CLIENT_ID_SUFFIX = '.apps.googleusercontent.com';

export function getGoogleOAuthClientConfig(): GoogleOAuthClientConfig {
  const raw = process.env.EXPO_PUBLIC_GOOGLE_OAUTH_CLIENT_ID;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  const valid =
    trimmed.length > GOOGLE_CLIENT_ID_SUFFIX.length &&
    trimmed.endsWith(GOOGLE_CLIENT_ID_SUFFIX) &&
    !trimmed.startsWith('your-') &&
    !trimmed.startsWith('replace-');

  if (!valid) {
    return {
      clientId: null,
      isConfigured: false,
      maskedPreview: 'Not configured',
    };
  }

  const tail = trimmed.slice(-34);
  return {
    clientId: trimmed,
    isConfigured: true,
    maskedPreview: `...${tail}`,
  };
}
