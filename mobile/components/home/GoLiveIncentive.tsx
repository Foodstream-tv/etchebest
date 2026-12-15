import { useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';

import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles } from '@/contexts/ThemeContext';

/** Shown where there is no live at all: invites to start cooking instead of a dead end (web `GoLiveIncentive`). */
export default function GoLiveIncentive() {
    const styles = useStyles();
    const { t } = useI18n();
    const router = useRouter();
    const openStudio = () => router.push('/(tabs)/studio' as never);

    return (
        <Card style={styles.card} testID="go-live-incentive">
            <Text style={styles.title} accessibilityRole="header">
                {t('incentive.title')}
            </Text>
            <Text style={styles.description}>{t('incentive.desc')}</Text>
            <View style={styles.actions}>
                <Button label={t('incentive.cta')} onPress={openStudio} testID="incentive-start" />
                <Button label={t('incentive.ctaSecondary')} variant="secondary" onPress={openStudio} testID="incentive-schedule" />
            </View>
        </Card>
    );
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    card: {
        padding: 24,
        backgroundColor: colors.field,
    },
    title: {
        color: colors.text,
        fontSize: 23,
        lineHeight: 29,
        fontFamily: fonts.display,
        textAlign: 'center',
    },
    description: {
        marginTop: 8,
        color: colors.muted,
        fontSize: 14,
        lineHeight: 22,
        textAlign: 'center',
    },
    actions: {
        marginTop: 20,
        gap: 10,
    },
}));
