import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { LayoutChangeEvent, Pressable, Text, View } from 'react-native';

import StreamView from '@/components/StreamView';
import { withAlpha } from '@/constants/theme';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

export type VideoTile = {
    id: string;
    stream: MediaStream;
    label: string;
    /** Mirrored like a looking glass (own front camera) */
    mirror?: boolean;
    cameraOff?: boolean;
    micOff?: boolean;
    onKick?: () => void;
};

const GAP = 8;
/** A phone films upright or lying down: a tile is as good as the bigger of the two pictures it can hold. */
const RATIOS = [3 / 4, 4 / 3] as const;

/**
 * Number of columns giving the biggest pictures for `count` tiles in a `width` x `height` stage: two people
 * are stacked on an upright phone, four make a 2 x 2 grid (web `computeGridLayout`).
 */
export function gridColumns(count: number, width: number, height: number): number {
    let best = { cols: 1, area: 0 };
    for (let cols = 1; cols <= count; cols += 1) {
        const rows = Math.ceil(count / cols);
        const tileWidth = (width - GAP * (cols - 1)) / cols;
        const tileHeight = (height - GAP * (rows - 1)) / rows;
        const area = Math.max(
            ...RATIOS.map((ratio) => {
                const pictureWidth = Math.min(tileWidth, tileHeight * ratio);
                return pictureWidth * (pictureWidth / ratio);
            })
        );
        if (area > best.area) best = { cols, area };
    }
    return best.cols;
}

/** A native video view keeps its last picture: a new key when a track starts or stops makes it draw again. */
function streamKey(stream: MediaStream): string {
    const tracks = (stream as { getVideoTracks?: () => MediaStreamTrack[] }).getVideoTracks?.() ?? [];
    return [stream.id, ...tracks.map((track) => `${track.id}:${track.readyState}:${track.muted}`)].join('|');
}

/** Everyone cooking in the live, side by side (web `VideoGrid`). */
export default function VideoGrid({ tiles }: Readonly<{ tiles: readonly VideoTile[] }>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const [size, setSize] = useState({ width: 0, height: 0 });

    const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
        setSize((current) => (current.width === layout.width && current.height === layout.height ? current : { width: layout.width, height: layout.height }));

    const cols = gridColumns(tiles.length, size.width, size.height);
    const rows: VideoTile[][] = [];
    for (let index = 0; index < tiles.length; index += cols) rows.push(tiles.slice(index, index + cols));

    return (
        <View style={styles.grid} onLayout={onLayout} testID="video-grid">
            {rows.map((row) => (
                <View key={row[0].id} style={styles.row}>
                    {row.map((tile) => (
                        <View key={tile.id} style={styles.tile} accessibilityLabel={t('broadcast.participantStreamAria', { name: tile.label })}>
                            <StreamView key={streamKey(tile.stream)} stream={tile.stream} style={styles.video} objectFit="cover" mirror={tile.mirror} />
                            {tile.cameraOff ? (
                                <View style={styles.cameraOff} testID={`camera-off-${tile.id}`}>
                                    <Ionicons name="videocam-off-outline" size={32} color={withAlpha(colors.onDark, 0.8)} />
                                </View>
                            ) : null}
                            {/* Alone on screen, there is nobody to tell apart. */}
                            {tiles.length > 1 ? (
                                <View style={styles.label}>
                                    <Text style={styles.labelText} numberOfLines={1}>
                                        {tile.label}
                                    </Text>
                                    {tile.micOff ? <Ionicons name="mic-off" size={13} color={colors.onDark} /> : null}
                                </View>
                            ) : null}
                            {tile.onKick ? (
                                <Pressable
                                    onPress={tile.onKick}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${t('broadcast.kickParticipant')} ${tile.label}`}
                                    style={styles.kick}
                                    testID={`kick-${tile.id}`}
                                >
                                    <Ionicons name="person-remove-outline" size={18} color={colors.onDark} />
                                </Pressable>
                            ) : null}
                        </View>
                    ))}
                </View>
            ))}
        </View>
    );
}

const useStyles = makeStyles(({ colors, radii }) => ({
    grid: {
        flex: 1,
        gap: GAP,
    },
    row: {
        flex: 1,
        flexDirection: 'row',
        gap: GAP,
    },
    tile: {
        flex: 1,
        borderRadius: radii.lg,
        overflow: 'hidden',
        backgroundColor: withAlpha(colors.onDark, 0.08),
    },
    video: {
        flex: 1,
    },
    cameraOff: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.video,
    },
    label: {
        position: 'absolute',
        left: 8,
        bottom: 8,
        maxWidth: '85%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: radii.sm,
        backgroundColor: withAlpha(colors.video, 0.6),
    },
    labelText: {
        flexShrink: 1,
        color: colors.onDark,
        fontSize: 12,
        fontWeight: '600',
    },
    kick: {
        position: 'absolute',
        top: 6,
        right: 6,
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: withAlpha(colors.video, 0.6),
    },
}));
