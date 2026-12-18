/**
 * The Google sign-in SDK remembers the last account it signed in with. Left alone, the next
 * "Continue with Google" reuses it without asking, even after a sign-out or an account deletion,
 * and silently signs into (or creates) a Foodstream account. These helpers make the SDK forget it.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';

export type GoogleSigninModule = typeof import('@react-native-google-signin/google-signin');

export const isExpoGo =
    Platform.OS !== 'web' && Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
/** The native SDK only exists in dev-client / production builds (not Expo Go, not web). */
export const isNativeGoogleSignInSupported = Platform.OS !== 'web' && !isExpoGo;

/** Lazy `require`: importing the package where its native side is missing throws. */
export function loadGoogleSignin(): GoogleSigninModule {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@react-native-google-signin/google-signin') as GoogleSigninModule;
}

/**
 * Forgets the Google account on this device. With `revoke`, also withdraws the app's access on
 * Google's side, so a later sign-up asks for consent again (used when the account is deleted).
 * Never throws: the Foodstream session is already gone, a Google failure must not block that.
 */
export async function forgetGoogleAccount({ revoke = false }: { revoke?: boolean } = {}): Promise<void> {
    if (!isNativeGoogleSignInSupported) return;
    let GoogleSignin: GoogleSigninModule['GoogleSignin'];
    try {
        GoogleSignin = loadGoogleSignin().GoogleSignin;
    } catch {
        return;
    }
    if (revoke) {
        try {
            await GoogleSignin.revokeAccess();
        } catch {
            // Not signed in with Google, or offline: signing out below is still worth doing.
        }
    }
    try {
        await GoogleSignin.signOut();
    } catch {
        // Nothing to forget.
    }
}
