import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';

/**
 * How much of a view the on-screen keyboard covers, to use as its bottom padding. `KeyboardAvoidingView`
 * measures itself from its parent, not from the screen: below a header or a video it believes it is higher
 * than it is, and leaves the field behind the keyboard. Put `ref` and `onLayout` on the view to protect.
 */
export function useKeyboardOverlap() {
    const ref = useRef<React.ComponentRef<typeof View>>(null);
    const keyboardTop = useRef<number | null>(null);
    const [overlap, setOverlap] = useState(0);

    const measure = useCallback(() => {
        const top = keyboardTop.current;
        if (top === null) {
            setOverlap(0);
            return;
        }
        ref.current?.measureInWindow((_x, y, _width, height) => {
            // Closed again while measuring.
            if (keyboardTop.current !== null) setOverlap(Math.max(0, Math.round(y + height - top)));
        });
    }, []);

    useEffect(() => {
        const shown = Keyboard.addListener('keyboardDidShow', (event) => {
            keyboardTop.current = event.endCoordinates.screenY;
            measure();
        });
        const hidden = Keyboard.addListener('keyboardDidHide', () => {
            keyboardTop.current = null;
            measure();
        });
        return () => {
            shown.remove();
            hidden.remove();
        };
    }, [measure]);

    return { ref, overlap, onLayout: measure };
}
