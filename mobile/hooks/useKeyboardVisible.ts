import { useEffect, useState } from 'react';
import { Keyboard } from 'react-native';

/** True while the on-screen keyboard is open: a screen can then give its room to what is being typed. */
export function useKeyboardVisible(): boolean {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const shown = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
        const hidden = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
        return () => {
            shown.remove();
            hidden.remove();
        };
    }, []);

    return visible;
}
