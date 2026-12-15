import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import AuthLayout from '@/components/auth/AuthLayout';
import { blurActiveElementOnWeb } from '@/components/auth/helpers';
import FloatingLabelInput from '@/components/FloatingLabelInput';
import Button from '@/components/ui/Button';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import apiService from '@/services/api';
import { isApiError, rateLimitedMessage } from '@/utils/authErrors';
import { toast } from '@/utils/toast';

const MIN_LENGTH = 8;

/** New password from the link of the reset e-mail: `/reset-password?token=…` (web `reset-password`). */
export default function ResetPasswordScreen() {
    const { t } = useI18n();
    const { colors } = useTheme();
    const styles = useStyles();
    const router = useRouter();
    const params = useLocalSearchParams<{ token?: string | string[] }>();
    const token = ((Array.isArray(params.token) ? params.token[0] : params.token) ?? '').trim();

    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [focused, setFocused] = useState<'password' | 'confirmation' | null>(null);
    const [hidden, setHidden] = useState(true);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const submittingRef = useRef(false);

    const goToLogin = useCallback(() => {
        blurActiveElementOnWeb();
        router.replace('/login');
    }, [router]);

    const submit = useCallback(async () => {
        if (submittingRef.current) return;
        if (password.length < MIN_LENGTH) {
            setError(t('auth.reset.errorLength'));
            return;
        }
        if (password !== confirmation) {
            setError(t('auth.reset.errorMatch'));
            return;
        }

        submittingRef.current = true;
        setError(null);
        setLoading(true);
        try {
            await apiService.resetPassword(token, password);
            toast.success(t('auth.reset.success'), { position: 'top', force: true });
            goToLogin();
        } catch (err) {
            // 400: link already used or older than 30 minutes. Anything else is not the fault of the link.
            const expired = isApiError(err) && err.status === 400;
            setError(rateLimitedMessage(err, t) ?? (expired ? t('auth.reset.errorInvalidToken') : t('auth.forgot.errorGeneric')));
        } finally {
            submittingRef.current = false;
            setLoading(false);
        }
    }, [confirmation, goToLogin, password, t, token]);

    const field = (key: 'password' | 'confirmation', label: string, value: string, onChange: (next: string) => void) => (
        <FloatingLabelInput
            label={label}
            iconName="lock-closed-outline"
            focused={focused === key}
            value={value}
            onChangeText={(next) => {
                onChange(next);
                setError(null);
            }}
            onFocus={() => setFocused(key)}
            onBlur={() => setFocused(null)}
            secureTextEntry={hidden}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType={key === 'password' ? 'next' : 'send'}
            onSubmitEditing={key === 'confirmation' ? submit : undefined}
            editable={!loading}
            testID={`reset-${key}`}
            trailingIcon={
                key === 'password' ? (
                    <Pressable
                        onPress={() => setHidden((current) => !current)}
                        hitSlop={12}
                        style={styles.eye}
                        accessibilityRole="button"
                        accessibilityLabel={hidden ? t('auth.password.show') : t('auth.password.hide')}
                    >
                        <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} />
                    </Pressable>
                ) : undefined
            }
        />
    );

    return (
        <AuthLayout
            testID="reset-password-screen"
            back={{ label: t('auth.forgot.backToSignin'), onPress: goToLogin, testID: 'reset-back' }}
            title={t('auth.reset.title')}
            subtitle={t('auth.reset.subtitle')}
        >
            {token ? (
                <>
                    {field('password', t('auth.reset.newPassword'), password, setPassword)}
                    {field('confirmation', t('auth.reset.confirmPassword'), confirmation, setConfirmation)}
                    {error ? (
                        <Text style={styles.error} accessibilityRole="alert">
                            {error}
                        </Text>
                    ) : null}
                    <Button label={loading ? t('auth.reset.submitting') : t('auth.reset.submit')} onPress={submit} loading={loading} testID="reset-submit" />
                </>
            ) : (
                <View style={styles.missing}>
                    <Text style={styles.error} accessibilityRole="alert">
                        {t('auth.reset.errorMissingToken')}
                    </Text>
                    <Button label={t('auth.forgot.title')} variant="secondary" onPress={() => router.replace('/forgot-password')} testID="reset-ask-again" />
                </View>
            )}
        </AuthLayout>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    eye: {
        padding: 4,
        marginLeft: 8,
    },
    error: {
        marginBottom: 12,
        color: colors.danger,
        fontSize: 14,
        fontWeight: '500',
    },
    missing: {
        gap: 8,
    },
}));
