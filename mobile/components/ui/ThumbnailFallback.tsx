import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet } from 'react-native';

/**
 * Visual of a live without thumbnail (web `ThumbnailFallback`): a warm dark plate with cutlery. Always dark,
 * in both themes, because the cards put white text over it. Fills its parent.
 */
export default function ThumbnailFallback() {
    return (
        <LinearGradient colors={['#3a2616', '#1a120c']} start={{ x: 0.3, y: 0.1 }} end={{ x: 0.8, y: 1 }} style={styles.fill}>
            <Ionicons name="restaurant-outline" size={40} color="rgba(217, 204, 182, 0.6)" />
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    fill: {
        ...StyleSheet.absoluteFill,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
