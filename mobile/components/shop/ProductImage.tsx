import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, StyleProp, View, ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/contexts/ThemeContext';

/** Remote shop picture: a neutral tile while it loads, an icon when it cannot be loaded (offline). Decorative. */
export default function ProductImage({ uri, style }: Readonly<{ uri: string; style?: StyleProp<ViewStyle> }>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const [failed, setFailed] = useState(false);

    return (
        <View style={[styles.frame, style]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {failed ? (
                <Ionicons name="image-outline" size={28} color={colors.muted} />
            ) : (
                <Image source={{ uri }} style={styles.image} resizeMode="cover" onError={() => setFailed(true)} />
            )}
        </View>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    frame: {
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.surfaceStrong,
    },
    image: {
        width: '100%',
        height: '100%',
    },
}));
