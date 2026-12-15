import React from 'react';
import { Platform, View, type ViewProps } from 'react-native';

import { useKeyboardOverlap } from '@/hooks/useKeyboardOverlap';

/**
 * Fills the screen and stops above the on-screen keyboard on Android, where an edge-to-edge window is no longer
 * resized: the ScrollView inside shrinks, which makes Android scroll to the focused field. On iOS, set
 * `automaticallyAdjustKeyboardInsets` on that ScrollView instead.
 */
export default function KeyboardSpace({ children, style, ...props }: Readonly<Omit<ViewProps, 'ref' | 'onLayout' | 'collapsable'>>) {
    // Not collapsable: a flattened view has no place on the screen to measure.
    const { ref, overlap, onLayout } = useKeyboardOverlap();
    return (
        <View
            {...props}
            ref={ref}
            onLayout={onLayout}
            collapsable={false}
            style={[{ flex: 1 }, style, { paddingBottom: Platform.OS === 'android' ? overlap : 0 }]}
        >
            {children}
        </View>
    );
}
