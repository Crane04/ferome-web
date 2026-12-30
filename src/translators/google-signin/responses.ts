import type {
  CancelledResponse,
  NativeModuleError,
  NoSavedCredentialFound,
  SignInResponse,
  SignInSilentlyResponse,
  SignInSuccessResponse,
  User,
} from '@react-native-google-signin/google-signin';

export const cancelled: CancelledResponse = Object.freeze({ type: 'cancelled', data: null });
export const noSavedCredentialFound: NoSavedCredentialFound = Object.freeze({
  type: 'noSavedCredentialFound',
  data: null,
});
export const success = (data: User): SignInSuccessResponse => ({ type: 'success', data });

export const isErrorWithCode = (error: any): error is NativeModuleError =>
  typeof error === 'object' && error !== null && 'code' in error;

export const isSuccessResponse = (response: SignInResponse): response is SignInSuccessResponse =>
  response.type === 'success';

export const isCancelledResponse = (response: SignInResponse): response is CancelledResponse =>
  response.type === 'cancelled';

export const isNoSavedCredentialFoundResponse = (
  response: SignInSilentlyResponse,
): response is NoSavedCredentialFound => response.type === 'noSavedCredentialFound';
