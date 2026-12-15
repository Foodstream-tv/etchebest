import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { formatScheduledDate } from '@/components/ui/LiveCard';
import ThumbnailFallback from '@/components/ui/ThumbnailFallback';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { deleteLive, LiveDTO } from '@/services/lives';
import { confirmAction } from '@/utils/confirm';
import { getPublicMediaUrl } from '@/utils/media';
import { toast } from '@/utils/toast';

type Props = {
    live: LiveDTO;
    width: number;
    /** Signed-in user, to offer the host actions on their own lives */
    userId?: string;
    onOpen: (live: LiveDTO) => void;
    onDeleted: (live: LiveDTO) => void;
};

/**
 * Card of the Lives tab (web `WatchTagSection`): picture with status, tags, date, audience and the actions
 * of the moment. The host manages their live from here, including deleting one that is stuck.
 */
export default function LiveTile({ live, width, userId, onOpen, onDeleted }: Readonly<Props>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t, locale } = useI18n();
    const router = useRouter();
    const [imageFailed, setImageFailed] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const title = live.title || t('nav.untitledLive');
    const author = live.user?.username;
    const isLive = live.status === 'live';
    const isHost = Boolean(userId && live.user?.id && userId === live.user.id);
    const viewers = live.current_viewers ?? 0;
    const thumbnailUrl = getPublicMediaUrl(live.thumbnail_url);

    const open = () => onOpen(live);
    const broadcast = (mode: 'host' | 'join') => router.push({ pathname: '/live-streaming', params: { mode, roomId: live.room_id } } as never);

    const confirmDelete = () =>
        confirmAction({
            title: t('watch.deleteLive'),
            message: t('watch.deleteLiveConfirm'),
            confirmLabel: t('common.delete'),
            cancelLabel: t('common.cancel'),
            destructive: true,
            onConfirm: async () => {
                setDeleting(true);
                try {
                    await deleteLive(live);
                    onDeleted(live);
                } catch {
                    setDeleting(false);
                    toast.error(t('watch.deleteLiveError'), { force: true });
                }
            },
        });

    let actions: React.ReactElement;
    if (isHost) {
        actions = (
            <>
                <Button label={isLive ? t('watch.sheet') : t('watch.details')} size="sm" variant="secondary" onPress={open} style={styles.action} testID={`live-details-${live.room_id}`} />
                <Button
                    label={isLive ? t('watch.myStudio') : t('watch.startLive')}
                    size="sm"
                    onPress={() => broadcast('host')}
                    icon={<Ionicons name="radio-outline" size={16} color={colors.onBrand} />}
                    style={styles.action}
                    testID={`live-host-${live.room_id}`}
                />
            </>
        );
    } else if (isLive) {
        actions = (
            <Button
                label={t('watch.joinLive')}
                size="sm"
                // The live page first: it plays the live and offers to join the kitchen, with the recording consent.
                onPress={open}
                icon={<Ionicons name="radio-outline" size={16} color={colors.onBrand} />}
                style={styles.action}
                testID={`live-join-${live.room_id}`}
            />
        );
    } else {
        actions = (
            <Button
                label={t('watch.room.reserve')}
                size="sm"
                onPress={open}
                icon={<Ionicons name="ticket-outline" size={16} color={colors.onBrand} />}
                style={styles.action}
                testID={`live-reserve-${live.room_id}`}
            />
        );
    }

    return (
        <View style={[styles.card, { width }]}>
            <Pressable
                onPress={open}
                style={styles.media}
                accessibilityRole="button"
                accessibilityLabel={t('home.card.watchAria', { title, author: author ?? 'Foodstream' })}
                testID={`live-card-${live.room_id || live.id}`}
            >
                {thumbnailUrl && !imageFailed ? (
                    <Image source={{ uri: thumbnailUrl }} style={styles.image} resizeMode="cover" onError={() => setImageFailed(true)} />
                ) : (
                    <ThumbnailFallback />
                )}
                <LinearGradient colors={['transparent', 'rgba(0, 0, 0, 0.25)', 'rgba(0, 0, 0, 0.8)']} style={styles.shade} />
                <Badge label={isLive ? t('watch.badge.live') : t('watch.badge.scheduled')} tone={isLive ? 'live' : 'scheduled'} style={styles.badge} />
                <View style={styles.titles}>
                    <Text style={styles.title} numberOfLines={2}>
                        {title}
                    </Text>
                    <Text style={styles.author} numberOfLines={1}>
                        {author ? t('common.by', { name: author }) : t('nav.chefRole')}
                    </Text>
                </View>
            </Pressable>

            <View style={styles.body}>
                {live.tags?.length ? (
                    <View style={styles.tags} accessibilityLabel={t('watch.liveTagsAria')}>
                        {live.tags.slice(0, 3).map((tag) => (
                            <Badge key={tag.id} label={tag.name} tone="soft" />
                        ))}
                    </View>
                ) : null}
                <View style={styles.info}>
                    <Ionicons name={isLive ? 'eye-outline' : 'calendar-outline'} size={16} color={colors.muted} />
                    <Text style={styles.infoText}>
                        {isLive
                            ? t('watch.viewersCount', { count: viewers, plural: viewers > 1 ? 's' : '' })
                            : t('watch.scheduledFor', { date: formatScheduledDate(live.scheduled_at, locale, t('watch.upcomingDate')) })}
                    </Text>
                </View>
                {/* Pushed down so that the buttons of a row line up whatever the content above. */}
                <View style={styles.actions}>{actions}</View>
                {isHost ? (
                    <Pressable
                        onPress={confirmDelete}
                        disabled={deleting}
                        style={[styles.delete, deleting && styles.deleting]}
                        accessibilityRole="button"
                        accessibilityState={{ busy: deleting, disabled: deleting }}
                        testID={`live-delete-${live.room_id}`}
                    >
                        <Ionicons name="trash-outline" size={16} color={colors.danger} />
                        <Text style={styles.deleteText}>{t('watch.deleteLive')}</Text>
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    card: {
        borderRadius: radii.card,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.card,
        overflow: 'hidden',
    },
    media: {
        height: 200,
        backgroundColor: colors.video,
        justifyContent: 'flex-end',
    },
    image: {
        position: 'absolute',
        width: '100%',
        height: '100%',
    },
    shade: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    badge: {
        position: 'absolute',
        top: 14,
        left: 14,
    },
    titles: {
        padding: 14,
    },
    title: {
        color: colors.onDark,
        fontSize: 19,
        fontWeight: '700',
        letterSpacing: -0.2,
    },
    author: {
        marginTop: 2,
        color: colors.onDark,
        fontSize: 13,
        opacity: 0.85,
    },
    body: {
        flex: 1,
        padding: 16,
        gap: 12,
    },
    tags: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    info: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    infoText: {
        flex: 1,
        color: colors.muted,
        fontSize: 13,
    },
    actions: {
        marginTop: 'auto',
        flexDirection: 'row',
        gap: 10,
    },
    action: {
        flex: 1,
    },
    delete: {
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    deleting: {
        opacity: 0.5,
    },
    deleteText: {
        color: colors.danger,
        fontSize: 14,
        fontWeight: '600',
    },
}));
