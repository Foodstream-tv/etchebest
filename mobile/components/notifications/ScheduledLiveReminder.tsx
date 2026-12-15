import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { authService } from '@/services/auth';
import { getMyScheduledLive, MyScheduledLive } from '@/services/social';

export type Urgency = 'upcoming' | 'imminent' | 'overdue';

const IMMINENT_MS = 10 * 60 * 1000;
const TICK_MS = 30_000;

export function getUrgency(scheduledAt: string | null | undefined, now: number): Urgency {
    const scheduled = scheduledAt ? new Date(scheduledAt).getTime() : Number.NaN;
    if (Number.isNaN(scheduled)) return 'upcoming';
    if (scheduled <= now) return 'overdue';
    return scheduled - now <= IMMINENT_MS ? 'imminent' : 'upcoming';
}

function formatTime(scheduledAt: string | null | undefined, locale: 'fr' | 'en'): string {
    const date = scheduledAt ? new Date(scheduledAt) : null;
    if (!date || Number.isNaN(date.getTime())) return '';
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(date);
}

const ICONS = { upcoming: 'calendar-outline', imminent: 'alarm-outline', overdue: 'radio-outline' } as const;

/**
 * Strip under the top bar reminding the user of the live they scheduled (web `ScheduledLiveToast`): orange, then
 * red in the last ten minutes, then black once the time has passed. A tap opens the broadcast screen. Hidden for
 * the session once dismissed, per live. In the page flow, so that it never covers anything.
 */
export default function ScheduledLiveReminder() {
    const styles = useStyles();
    const { colors, gradient } = useTheme();
    const { t, locale } = useI18n();
    const router = useRouter();
    const pathname = usePathname();

    const [live, setLive] = useState<MyScheduledLive | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [dismissedRoomId, setDismissedRoomId] = useState<string | null>(null);

    // Asked again on every page change: the live may have been scheduled, started or deleted meanwhile.
    useEffect(() => {
        let active = true;
        authService
            .getToken()
            .then((token) => (token ? getMyScheduledLive() : null))
            .then((next) => {
                if (!active) return;
                setLive(next);
                setNow(Date.now());
            })
            // A reminder is a nicety: a failure stays silent and keeps the previous one.
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [pathname]);

    const roomId = live?.room_id;
    useEffect(() => {
        if (!roomId) return;
        const timer = setInterval(() => setNow(Date.now()), TICK_MS);
        return () => clearInterval(timer);
    }, [roomId]);

    if (!live || live.room_id === dismissedRoomId) return null;

    const urgency = getUrgency(live.scheduled_at, now);
    const time = formatTime(live.scheduled_at, locale);
    const title = t(`notifications.scheduled.${urgency}Title`);
    const message = t(`notifications.scheduled.${urgency}Desc`, { title: live.title, time });
    const color = urgency === 'upcoming' ? colors.onBrand : colors.onDark;
    const fill = urgency === 'upcoming' ? gradient : urgency === 'imminent' ? ([colors.live, colors.live] as const) : (['#0a0a0a', '#0a0a0a'] as const);

    return (
        <LinearGradient colors={fill} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.strip}>
            <Pressable
                onPress={() => router.push({ pathname: '/live-streaming', params: { mode: 'host', roomId: live.room_id } } as never)}
                style={styles.content}
                accessibilityRole="button"
                accessibilityLabel={`${title} : ${message}`}
                testID={`scheduled-reminder-${urgency}`}
            >
                <Ionicons name={ICONS[urgency]} size={22} color={color} />
                <View style={styles.texts}>
                    <Text style={[styles.title, { color }]} numberOfLines={2}>
                        {title}
                    </Text>
                    <Text style={[styles.detail, { color }]} numberOfLines={1}>
                        {[live.title, time].filter(Boolean).join(' · ')}
                    </Text>
                </View>
            </Pressable>
            <Pressable
                onPress={() => setDismissedRoomId(live.room_id)}
                style={styles.dismiss}
                accessibilityRole="button"
                accessibilityLabel={t('notifications.scheduled.hideAria')}
                testID="scheduled-reminder-dismiss"
            >
                <Ionicons name="close" size={20} color={color} />
            </Pressable>
        </LinearGradient>
    );
}

const useStyles = makeStyles(() => ({
    strip: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    content: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 52,
        paddingLeft: 16,
        paddingVertical: 8,
    },
    texts: {
        flex: 1,
    },
    title: {
        fontSize: 14,
        fontWeight: '700',
    },
    detail: {
        fontSize: 12,
        marginTop: 1,
    },
    dismiss: {
        width: 48,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
}));
