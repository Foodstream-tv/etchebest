import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Text, View } from 'react-native';

import Button from '@/components/ui/Button';
import { withAlpha } from '@/constants/theme';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';

type Props = {
    isHost: boolean;
    signedIn: boolean;
    chef?: string;
    /** Places taken, or null while the room is unknown (signed out) */
    cooks: number | null;
    maxCooks: number;
    /** No place left for this user (someone who already has one can always come in) */
    full: boolean;
    /** "stage" stands where the video would be; "bar" is one compact row, under the player or above the keyboard */
    variant: 'stage' | 'bar';
    onHost: () => void;
    onJoin: () => void;
    onSignIn: () => void;
};

/**
 * Port of the web `LiveKitchenPanel`. A running live is a kitchen people join to cook with the chef (camera
 * and microphone on), not a stream to watch: say so, with the places left. Watching comes with the replay.
 */
export default function KitchenPanel({ isHost, signedIn, chef, cooks, maxCooks, full, variant, onHost, onJoin, onSignIn }: Readonly<Props>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();

    const title = chef ? t('watch.room.cookLiveTitle', { chef }) : t('watch.room.cookLiveTitleNoChef');
    const places = cooks === null ? null : t('watch.room.cooksCount', { count: cooks, max: maxCooks });
    const size = variant === 'bar' ? 'sm' : 'md';

    let action: React.ReactElement;
    if (isHost) {
        action = (
            <Button
                label={t('watch.room.accessHostStudio')}
                size={size}
                icon={<Ionicons name="radio-outline" size={18} color={colors.onBrand} />}
                onPress={onHost}
                testID="live-host-studio"
            />
        );
    } else if (full) {
        action = (
            <Text style={styles.text} testID="live-kitchen-full">
                {t('watch.room.kitchenFull')}
            </Text>
        );
    } else if (signedIn) {
        action = (
            <Button
                label={t('watch.room.joinKitchen')}
                variant="danger"
                size={size}
                icon={<Ionicons name="restaurant-outline" size={18} color={colors.onDark} />}
                onPress={onJoin}
                testID="live-join"
            />
        );
    } else {
        action = (
            <Button
                label={t('live.signInToJoin')}
                size={size}
                icon={<Ionicons name="log-in-outline" size={18} color={colors.onBrand} />}
                onPress={onSignIn}
                testID="live-signin-to-join"
            />
        );
    }

    if (variant === 'bar') {
        return (
            <View style={styles.bar} testID="kitchen-bar">
                <View style={styles.barText}>
                    <Text style={styles.barTitle}>{isHost ? title : t('watch.room.cookLiveBar')}</Text>
                    {places ? <Text style={styles.barPlaces}>{places}</Text> : null}
                </View>
                <View style={styles.barAction}>{action}</View>
            </View>
        );
    }

    return (
        <View style={styles.stage} testID="kitchen-panel">
            <LinearGradient
                colors={[withAlpha(colors.live, 0.4), withAlpha(colors.live, 0.08), withAlpha(colors.video, 0)]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.glow}
            />
            <Text style={styles.title} accessibilityRole="header">
                {title}
            </Text>
            {isHost ? null : <Text style={styles.text}>{t('watch.room.cookLiveDesc')}</Text>}
            {places ? <Text style={styles.places}>{places}</Text> : null}
            {action}
        </View>
    );
}

const useStyles = makeStyles(({ colors, radii, fonts }) => ({
    stage: {
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 24,
        paddingVertical: 22,
        backgroundColor: colors.video,
        overflow: 'hidden',
    },
    glow: {
        position: 'absolute',
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
    },
    title: {
        color: colors.onDark,
        fontSize: 22,
        fontFamily: fonts.display,
        textAlign: 'center',
    },
    text: {
        color: withAlpha(colors.onDark, 0.8),
        fontSize: 14,
        lineHeight: 20,
        textAlign: 'center',
    },
    places: {
        color: colors.onDark,
        fontSize: 13,
        fontWeight: '600',
        paddingHorizontal: 14,
        paddingVertical: 5,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: withAlpha(colors.onDark, 0.2),
        backgroundColor: withAlpha(colors.onDark, 0.1),
        overflow: 'hidden',
    },
    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: colors.video,
    },
    barText: {
        flex: 1,
    },
    barTitle: {
        color: colors.onDark,
        fontSize: 14,
        fontWeight: '700',
    },
    barPlaces: {
        color: withAlpha(colors.onDark, 0.75),
        fontSize: 12,
    },
    barAction: {
        maxWidth: '60%',
    },
}));
