import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';

import FiltersSheet from '@/components/home/FiltersSheet';
import ListHero from '@/components/lives/ListHero';
import LivesList, { ListSection } from '@/components/lives/LivesList';
import ReplayTile from '@/components/lives/ReplayTile';
import TagCarousel from '@/components/lives/TagCarousel';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Screen from '@/components/ui/Screen';
import { EmptyState } from '@/components/ui/States';
import { useI18n } from '@/contexts/LanguageContext';
import { makeStyles, useTheme } from '@/contexts/ThemeContext';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useLivesFeed } from '@/hooks/useLivesFeed';
import { useSessionUser } from '@/hooks/useSessionUser';
import { LiveDTO } from '@/services/lives';
import { groupByTag } from '@/utils/groupByTag';

// Same numbers as the web: replays per page, and how many the "recently added" row shows.
const PAGE_SIZE = 48;
const RECENT_COUNT = 12;
const MAX_CARD_WIDTH = 320;

/** An ended live without a recording would only open a "replay not ready" card. */
export const hasRecording = (live: LiveDTO): boolean => Boolean(live.has_replay || live.replay_url);

export default function ReplaysScreen() {
    const styles = useStyles();
    const { colors } = useTheme();
    const { t } = useI18n();
    const router = useRouter();
    const user = useSessionUser();

    const [query, setQuery] = useState('');
    const [tags, setTags] = useState<string[]>([]);
    const [filtersOpen, setFiltersOpen] = useState(false);

    const debouncedQuery = useDebouncedValue(query.trim(), 350);
    // Ended lives rarely change: poll slowly.
    const feed = useLivesFeed({ q: debouncedQuery, tag: tags, status: 'ended', pageSize: PAGE_SIZE, pollMs: 60_000, filter: hasRecording });
    const replays = feed.lives;
    const count = replays.length;

    const openReplay = useCallback(
        (live: LiveDTO) => router.push({ pathname: '/live-viewer', params: { roomId: live.room_id, roomName: live.title } } as never),
        [router]
    );

    const row = (key: string, title: string, items: LiveDTO[]): ListSection => ({
        key,
        element: (
            <TagCarousel
                title={title}
                lives={items}
                maxCardWidth={MAX_CARD_WIDTH}
                italicStart
                renderCard={(replay, width) => <ReplayTile replay={replay} width={width} userId={user?.id} onOpen={openReplay} onDeleted={() => feed.remove(replay.id)} />}
                testID={`section-${key}`}
            />
        ),
    });

    const byTag = groupByTag(replays, t('replays.tagOther'));
    const sections = byTag.map(({ tagName, lives }) => row(tagName, tagName, lives));
    // The latest first, whatever their tag; useless when it would only repeat the single row below it.
    if (count > 0 && !(byTag.length === 1 && count <= RECENT_COUNT)) {
        sections.unshift(row('recent', t('replays.recentTitle'), replays.slice(0, RECENT_COUNT)));
    }

    return (
        <Screen edges={[]} testID="replays-screen">
            <LivesList
                feed={feed}
                sections={sections}
                header={
                    <ListHero
                        title={t('replays.heroTitle')}
                        description={
                            <>
                                {t('replays.heroDesc')}
                                {/* The server total includes lives without a recording: only announce a count when everything is loaded. */}
                                {!feed.loading && !feed.error && !feed.hasMore ? (
                                    <Text style={styles.count}> {t('replays.count', { count, plural: count > 1 ? 's' : '' })}.</Text>
                                ) : null}
                            </>
                        }
                        actions={
                            <>
                                <Button
                                    label={t('replays.refresh')}
                                    size="sm"
                                    variant="secondary"
                                    disabled={feed.loading || feed.refreshing}
                                    onPress={() => void feed.refresh()}
                                    icon={<Ionicons name="refresh" size={16} color={colors.text} />}
                                    testID="replays-refresh"
                                />
                                <Button
                                    label={t('replays.seeLives')}
                                    size="sm"
                                    onPress={() => router.push('/(tabs)/lives' as never)}
                                    icon={<Ionicons name="videocam-outline" size={16} color={colors.onBrand} />}
                                    testID="replays-see-lives"
                                />
                            </>
                        }
                        query={query}
                        onChangeQuery={setQuery}
                        searchPlaceholder={t('replays.searchPlaceholder')}
                        searchTestID="replays-search"
                        filterCount={tags.length}
                        onOpenFilters={() => setFiltersOpen(true)}
                    />
                }
                empty={
                    <Card>
                        <EmptyState icon="play-circle-outline" title={t('replays.emptyTitle')} description={t('replays.emptyDesc')} testID="feed-empty" />
                    </Card>
                }
                errorTitle={t('replays.errorTitle')}
                loadingLabel={t('replays.loadingAria')}
                loadMoreLabel={t('replays.loadMore')}
                loadMoreErrorLabel={t('replays.loadMoreError')}
            />
            <FiltersSheet visible={filtersOpen} value={tags} onClose={() => setFiltersOpen(false)} onApply={setTags} />
        </Screen>
    );
}

const useStyles = makeStyles(({ colors }) => ({
    count: {
        color: colors.text,
        fontWeight: '600',
    },
}));
