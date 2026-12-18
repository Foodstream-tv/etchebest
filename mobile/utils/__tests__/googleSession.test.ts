import { forgetGoogleAccount, isNativeGoogleSignInSupported } from '@/utils/googleSession';

// jest.mock calls are hoisted above the import.
const mockRevokeAccess = jest.fn();
const mockSignOut = jest.fn();

jest.mock('expo-constants', () => ({
    default: { executionEnvironment: 'standalone' },
    ExecutionEnvironment: { StoreClient: 'storeClient' },
}));
jest.mock(
    '@react-native-google-signin/google-signin',
    () => ({ GoogleSignin: { revokeAccess: mockRevokeAccess, signOut: mockSignOut } })
);

describe('forgetGoogleAccount', () => {
    beforeEach(() => {
        mockRevokeAccess.mockReset().mockResolvedValue(null);
        mockSignOut.mockReset().mockResolvedValue(null);
    });

    it('runs where the native SDK exists', () => {
        expect(isNativeGoogleSignInSupported).toBe(true);
    });

    it('signs out of Google on a sign-out, keeping the grant', async () => {
        await forgetGoogleAccount();
        expect(mockSignOut).toHaveBeenCalledTimes(1);
        expect(mockRevokeAccess).not.toHaveBeenCalled();
    });

    it('withdraws the grant then signs out when the account is deleted', async () => {
        await forgetGoogleAccount({ revoke: true });
        expect(mockRevokeAccess).toHaveBeenCalledTimes(1);
        expect(mockSignOut).toHaveBeenCalledTimes(1);
        expect(mockRevokeAccess.mock.invocationCallOrder[0]).toBeLessThan(mockSignOut.mock.invocationCallOrder[0]);
    });

    it('never throws: the Foodstream session is already gone', async () => {
        mockRevokeAccess.mockRejectedValue(new Error('SIGN_IN_REQUIRED'));
        mockSignOut.mockRejectedValue(new Error('offline'));
        await expect(forgetGoogleAccount({ revoke: true })).resolves.toBeUndefined();
        expect(mockSignOut).toHaveBeenCalledTimes(1);
    });
});
