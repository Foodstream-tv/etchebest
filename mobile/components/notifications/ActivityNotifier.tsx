import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useI18n } from '@/contexts/LanguageContext';
import { usePolling } from '@/hooks/usePolling';
import { authService } from '@/services/auth';
import { getMyActivities } from '@/services/social';
import { storage } from '@/services/storage';
import { toast } from '@/utils/toast';

const POLL_MS = 30_000;

/** Only letters, digits, `.`, `-` and `_` are accepted by SecureStore. */
export const lastActivityKey = (userId: string) => `last_activity_${userId.replaceAll(/[^\w.-]/g, '_')}`;

/**
 * Tells the user about new activity (a follow, a live…) with a toast, every 30 s while the tabs are on screen
 * (web `NotificationPoller`). Two differences, made for a phone: the date of the last activity is stored instead
 * of every id (SecureStore holds small values only), and the first check on a device stays silent instead of
 * announcing the last thirty days. The toast respects the notification settings (see utils/toast).
 */
export default function ActivityNotifier() {
    const { t } = useI18n();
    const pathname = usePathname();
    const latest = useRef({ t, pathname });
    useEffect(() => {
        latest.current = { t, pathname };
    });

    usePolling(async () => {
        const [token, user] = await Promise.all([authService.getToken(), authService.getUser()]);
        if (!token || !user?.id) return;

        const key = lastActivityKey(user.id);
        const [activities, stored] = await Promise.all([getMyActivities(), storage.getItem(key)]);
        const dates = activities.map((activity) => Date.parse(activity.created_at)).filter((time) => !Number.isNaN(time));
        const newest = Math.max(0, ...dates);
        const lastSeen = stored === null ? null : Number(stored);
        if (lastSeen === null || newest > lastSeen) await storage.setItem(key, String(newest));

        // The profile lists the activity itself: nothing to announce there.
        if (lastSeen === null || latest.current.pathname === '/profil') return;

        const unread = activities.filter((activity) => Date.parse(activity.created_at) > lastSeen);
        if (unread.length === 0) return;
        const [first] = [...unread].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
        const more = unread.length > 1 ? ` (+${unread.length - 1})` : '';
        // Only one toast fits a phone: the latest activity, and how many others there are.
        toast.info(`${latest.current.t('notifications.newActivity')}${more} — ${first.text}`, { position: 'top' });
    }, POLL_MS);

    return null;
}
