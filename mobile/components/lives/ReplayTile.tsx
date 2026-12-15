import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, Pressable, Share, Text, View } from 'react-native';

import Sheet from '@/components/profile/Sheet';
import Avatar from '@/components/ui/Avatar';
import Badge from '@/components/ui/Badge';
import ThumbnailFallback from '@/components/ui/ThumbnailFallback';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { getReplayWebUrl } from '@/lib/calendar';
import { formatReplayDate, replayDate } from '@/lib/replayDate';
import { deleteLive, liveHostImage, LiveDTO } from '@/services/lives';
import { confirmAction } from '@/utils/confirm';
import { getPublicMediaUrl } from '@/utils/media';
import { toast } from '@/utils/toast';

type Props = {
    replay: LiveDTO;
    width: number;
    userId?: string;
    onOpen: (replay: LiveDTO) => void;
    onDeleted: (replay: LiveDTO) => void;
};

/** Card of the Replays tab (web `ReplayCarouselSection`): picture, views, host, age, tags and an options menu. */
export default function ReplayTile({ replay, width, userId, onOpen, onDeleted }: Readonly<Props>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t, locale } = useI18n();
    const [imageFailed, setImageFailed] = useState(false);
    const [menuOpen, setMenuOpen] = useState(false);

    const title = replay.title || t('nav.untitledLive');
    const creator = replay.user?.username || t('nav.chefRole');
    const isOwner = Boolean(userId && replay.user?.id && userId === replay.user.id);
    const views = replay.view_count ?? 0;
    const thumbnailUrl = getPublicMediaUrl(replay.thumbnail_url);
    const meta = [creator, formatReplayDate(replayDate(replay), locale)].filter(Boolean).join(' · ');

    const share = async () => {
        setMenuOpen(false);
        const url = getReplayWebUrl(replay.room_id);
        try {
            await Share.share({ title, message: `${t('replays.shareText')} : ${title}\n${url}` });
        } catch {
            // Dismissed, or no share sheet in this browser.
        }
    };

    const remove = () => {
        setMenuOpen(false);
        confirmAction({
            title: t('replays.delete'),
            message: t('replays.deleteConfirm'),
            confirmLabel: t('common.delete'),
            cancelLabel: t('common.cancel'),
            destructive: true,
            onConfirm: async () => {
                try {
                    await deleteLive(replay);
                    onDeleted(replay);
                } catch {
                    toast.error(t('replays.deleteError'), { force: true });
                }
            },
        });
    };

    return (
        <View style={[styles.card, { width }]}>
            <Pressable
                onPress={() => onOpen(replay)}
                accessibilityRole="button"
                accessibilityLabel={t('replays.viewReplayAria', { title, creator })}
                testID={`live-card-${replay.room_id || replay.id}`}
            >
                <View style={styles.media}>
                    {thumbnailUrl && !imageFailed ? (
                        <Image source={{ uri: thumbnailUrl }} style={styles.image} resizeMode="cover" onError={() => setImageFailed(true)} />
                    ) : (
                        <ThumbnailFallback />
                    )}
                    <Badge label={t('replays.badgeVideo')} tone="replay" style={styles.badge} />
                    <Badge label={t('replays.views', { count: views, plural: views > 1 ? 's' : '' })} tone="dark" style={styles.views} />
                </View>
                <View style={styles.body}>
                    <Avatar uri={liveHostImage(replay)} name={creator} size={40} />
                    <View style={styles.texts}>
                        <Text style={styles.title} numberOfLines={2}>
                            {title}
                        </Text>
                        <Text style={styles.meta} numberOfLines={1}>
                            {meta}
                        </Text>
                        {replay.dish_name ? (
                            <Text style={styles.meta} numberOfLines={1}>
                                {replay.dish_name}
                            </Text>
                        ) : null}
                        {replay.tags?.length ? (
                            <View style={styles.tags}>
                                {replay.tags.slice(0, 3).map((tag) => (
                                    <Badge key={tag.id} label={tag.name} />
                                ))}
                            </View>
                        ) : null}
                    </View>
                </View>
            </Pressable>

            <Pressable
                onPress={() => setMenuOpen(true)}
                style={({ pressed }) => [styles.menuButton, { top: Math.round((width * 9) / 16) + 4 }, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`${t('replays.optionsAria')} : ${title}`}
                testID={`replay-menu-${replay.room_id}`}
            >
                <Ionicons name="ellipsis-vertical" size={18} color={colors.muted} />
            </Pressable>

            <Sheet visible={menuOpen} title={title} onClose={() => setMenuOpen(false)}>
                <Pressable onPress={() => void share()} style={({ pressed }) => [styles.option, pressed && styles.pressed]} accessibilityRole="button" testID="replay-share">
                    <Ionicons name="share-social-outline" size={20} color={colors.text} />
                    <Text style={styles.optionText}>{t('replays.share')}</Text>
                </Pressable>
                {isOwner ? (
                    <Pressable onPress={remove} style={({ pressed }) => [styles.option, pressed && styles.pressed]} accessibilityRole="button" testID="replay-delete">
                        <Ionicons name="trash-outline" size={20} color={colors.danger} />
                        <Text style={[styles.optionText, styles.danger]}>{t('replays.delete')}</Text>
                    </Pressable>
                ) : null}
            </Sheet>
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
        aspectRatio: 16 / 9,
        backgroundColor: colors.video,
    },
    image: {
        width: '100%',
        height: '100%',
    },
    badge: {
        position: 'absolute',
        top: 12,
        left: 12,
    },
    views: {
        position: 'absolute',
        bottom: 12,
        left: 12,
    },
    body: {
        flexDirection: 'row',
        gap: 12,
        paddingLeft: 14,
        // Room for the options button, which sits outside of the pressable card.
        paddingRight: 48,
        paddingVertical: 14,
    },
    texts: {
        flex: 1,
    },
    title: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '700',
    },
    meta: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 13,
    },
    tags: {
        marginTop: 8,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    menuButton: {
        position: 'absolute',
        right: 2,
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        backgroundColor: colors.surfaceStrong,
    },
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
        minHeight: 52,
        paddingHorizontal: 8,
        borderRadius: radii.md,
    },
    optionText: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '600',
    },
    danger: {
        color: colors.danger,
    },
}));
