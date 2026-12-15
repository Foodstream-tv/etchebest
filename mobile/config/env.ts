import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { resolveApiBaseUrl } from './apiUrl';

// In development the API address follows Metro's (see ./apiUrl). `localhost` is only a dev convenience:
// a release build made without EXPO_PUBLIC_API_BASE_URL must not silently talk to localhost (every
// request would fail, cleartext being blocked anyway): it has no API URL and requests fail with an
// explicit configuration error.
const apiBaseUrl = resolveApiBaseUrl({
  configured: process.env.EXPO_PUBLIC_API_BASE_URL,
  hostUri: Constants.expoConfig?.hostUri,
  isDev: __DEV__,
  platform: Platform.OS,
});

if (!__DEV__ && !apiBaseUrl) {
  console.error('EXPO_PUBLIC_API_BASE_URL is not set: set it in the EAS build profile (https URL).');
}

export const config = {
  // API
  apiBaseUrl,
  apiTimeout: Number.parseInt(process.env.EXPO_PUBLIC_API_TIMEOUT || '10000', 10),

  // Auth storage keys
  tokenKey: process.env.EXPO_PUBLIC_TOKEN_KEY || 'auth_token',
  userKey: process.env.EXPO_PUBLIC_USER_KEY || 'auth_user',

  // Google OAuth
  googleClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '414632431427-9ajn5ro5smg90dij8nkhocq9cqvm7m5k.apps.googleusercontent.com',
  googleAndroidClientId: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
  googleRedirectUri: process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_URI || '',

  // Live player of a running live, off by default as on the web (NEXT_PUBLIC_LIVE_VIEWER): a live is joined
  // to cook with the chef, and watched afterwards as a replay.
  liveViewer: process.env.EXPO_PUBLIC_LIVE_VIEWER === 'true',
} as const;

export default config;
