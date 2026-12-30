import type { NativeModuleError, statusCodes as packageStatusCodes } from '@react-native-google-signin/google-signin';

export const statusCodes: typeof packageStatusCodes = Object.freeze({
  SIGN_IN_CANCELLED: 'SIGN_IN_CANCELLED',
  IN_PROGRESS: 'IN_PROGRESS',
  PLAY_SERVICES_NOT_AVAILABLE: 'PLAY_SERVICES_NOT_AVAILABLE',
  SIGN_IN_REQUIRED: 'SIGN_IN_REQUIRED',
  NULL_PRESENTER: 'NULL_PRESENTER',
});

export function createError(code: string, message: string): NativeModuleError {
  return Object.assign(new Error(`@ferome/web: ${message}`), { code });
}

export function notSupported(feature: string, reason: string): NativeModuleError {
  return createError('NOT_SUPPORTED_ON_WEB', `${feature} is not supported on web yet. ${reason}`);
}

export function missingClientId(): NativeModuleError {
  const origin = window.location.origin;
  const origins = [...new Set(['http://localhost', 'http://localhost:8081', origin])];
  return createError(
    'DEVELOPER_ERROR',
    [
      'Google Sign-In on web needs a webClientId.',
      '1. Open https://console.cloud.google.com/auth/clients and choose "Create client".',
      '2. Pick the application type "Web application".',
      '3. Under "Authorized JavaScript origins", add:',
      ...origins.map((item) => `     ${item}`),
      '4. Pass the client ID to GoogleSignin.configure({ webClientId: "..." }) before calling signIn().',
      'If the client ID comes from an EXPO_PUBLIC_ variable, restart Expo after changing it.',
    ].join('\n'),
  );
}
