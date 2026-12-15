import React from 'react';
import { ActivityIndicator, FlatList, RefreshControl, Text, View } from 'react-native';

import { THEME_TOGGLE_CLEARANCE } from '@/components/app/ThemeToggleButton';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Skeleton from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/States';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { LivesFeed } from '@/hooks/useLivesFeed';

export type ListSection = { key: string; element: React.ReactElement };

type LivesListProps = {
    feed: LivesFeed;
    header: React.ReactElement;
    /** One entry per carousel, in order */
    sections: ListSection[];
    /** Shown instead of the sections when there is nothing to list */
    empty: React.ReactElement;
    errorTitle: string;
    loadingLabel: string;
    loadMoreLabel: string;
    loadMoreErrorLabel: string;
};

/**
 * Shared body of the Lives and Replays tabs: carousels, skeletons, error, empty, "load more", pull-to-refresh.
 * The next page is only loaded on demand, as on the web: it adds cards to the rows above, so doing it while
 * scrolling would move what the user is reading.
 */
export default function LivesList({ feed, header, sections, empty, errorTitle, loadingLabel, loadMoreLabel, loadMoreErrorLabel }: Readonly<LivesListProps>) {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();

    let body: React.ReactElement | null = null;
    if (feed.loading) {
        body = (
            <View style={styles.skeletons} accessibilityRole="progressbar" accessibilityLabel={loadingLabel} testID="feed-loading">
                {[0, 1].map((key) => (
                    <Card key={key}>
                        <Skeleton height={190} radius={0} />
                        <View style={styles.skeletonBody}>
                            <Skeleton height={16} width="70%" />
                            <Skeleton height={12} width="40%" />
                        </View>
                    </Card>
                ))}
            </View>
        );
    } else if (feed.lives.length === 0) {
        body = feed.error ? (
            <Card>
                <ErrorState title={errorTitle} error={feed.errorCause ?? feed.error} onRetry={() => void feed.refresh()} testID="feed-error" />
            </Card>
        ) : (
            empty
        );
    }

    // Pages can be empty once the lives without a recording are left out: the button must stay reachable then.
    const showFooter = !feed.loading && !feed.error && (feed.hasMore || feed.loadingMore);

    return (
        <FlatList
            data={body ? [] : sections}
            keyExtractor={(section) => section.key}
            renderItem={({ item }) => <View style={styles.section}>{item.element}</View>}
            ListHeaderComponent={
                <View style={styles.padded}>
                    {header}
                    {body}
                </View>
            }
            ListFooterComponent={
                showFooter ? (
                    <View style={styles.footer}>
                        {feed.loadingMore ? <ActivityIndicator color={colors.orange} /> : null}
                        {feed.loadMoreError ? (
                            <Text style={styles.footerError} accessibilityRole="alert">
                                {loadMoreErrorLabel}
                            </Text>
                        ) : null}
                        {feed.hasMore && !feed.loadingMore ? (
                            <Button label={feed.loadMoreError ? t('common.retry') : loadMoreLabel} variant="secondary" size="sm" onPress={() => void feed.loadMore()} testID="feed-load-more" />
                        ) : null}
                    </View>
                ) : undefined
            }
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={<RefreshControl refreshing={feed.refreshing} onRefresh={() => void feed.refresh()} tintColor={colors.orange} />}
        />
    );
}

const useStyles = makeStyles(({ colors }) => ({
    content: {
        paddingBottom: THEME_TOGGLE_CLEARANCE,
    },
    padded: {
        paddingHorizontal: 20,
    },
    section: {
        marginTop: 8,
        marginBottom: 24,
    },
    skeletons: {
        gap: 16,
    },
    skeletonBody: {
        padding: 16,
        gap: 10,
    },
    footer: {
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 20,
        paddingBottom: 12,
    },
    footerError: {
        color: colors.danger,
        fontSize: 13,
        textAlign: 'center',
    },
}));
