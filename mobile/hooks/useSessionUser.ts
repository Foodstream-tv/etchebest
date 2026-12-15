import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';

import { authService, StoredUser } from '@/services/auth';

/** The signed-in user kept on the device (null when signed out), read again on every page change: the profile may have been edited. */
export function useSessionUser(): StoredUser | null {
    const pathname = usePathname();
    const [user, setUser] = useState<StoredUser | null>(null);

    useEffect(() => {
        let active = true;
        authService
            .getUser()
            .then((stored) => {
                if (active) setUser(stored);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [pathname]);

    return user;
}
