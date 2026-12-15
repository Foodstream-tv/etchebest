import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';

import FiltersSheet from '@/components/home/FiltersSheet';
import GoLiveIncentive from '@/components/home/GoLiveIncentive';
import ListHero from '@/components/lives/ListHero';
import LivesList from '@/components/lives/LivesList';
import LiveTile from '@/components/lives/LiveTile';
import TagCarousel from '@/components/lives/TagCarousel';
import Card from '@/components/ui/Card';
import Screen from '@/components/ui/Screen';
import SegmentedControl from '@/components/ui/SegmentedControl';
import { EmptyState } from '@/components/ui/States';
import { ALL_TAG, TAGS_SEPARATOR } from '@/constants/tags';
import { useI18n } from '@/contexts/LanguageContext';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useLivesFeed } from '@/hooks/useLivesFeed';
import { useSessionUser } from '@/hooks/useSessionUser';
import { LiveDTO, LiveStatusFilter } from '@/services/lives';
import { groupByTag } from '@/utils/groupByTag';

const MAX_CARD_WIDTH = 430;

type StatusTab = Extract<LiveStatusFilter, 'all' | 'live' | 'scheduled'>;

/** Route params can be string | string[] depending on the router. */
function firstParam(value: string | string[] | undefined): string {
    return (Array.isArray(value) ? value[0] : value) ?? '';
}

/** Tags arrive as `tag=BBQ` (category card) and/or `tags=Asiatique|Healthy` (several filters from Home). */
export function parseTagParams(tag: string | string[] | undefined, tags: string | string[] | undefined): string[] {
    const raw = [firstParam(tags), firstParam(tag)].join(TAGS_SEPARATOR);
    const unique = new Set(
        raw
            .split(TAGS_SEPARATOR)
            .map((item) => item.trim())
            .filter((item) => item && item !== ALL_TAG && item !== 'All')
    );
    return Array.from(unique);
}

export default function LivesScreen() {
    const { t } = useI18n();
    const router = useRouter();
    const user = useSessionUser();
    const params = useLocalSearchParams<{ q?: string; tag?: string; tags?: string }>();

    const [query, setQuery] = useState(firstParam(params.q));
    const [tags, setTags] = useState<string[]>(() => parseTagParams(params.tag, params.tags));
    const [tab, setTab] = useState<StatusTab>('all');
    const [filtersOpen, setFiltersOpen] = useState(false);

    // Home categories / search deep-link into this tab while it is already mounted.
    const paramQ = firstParam(params.q);
    const paramTagsKey = parseTagParams(params.tag, params.tags).join(TAGS_SEPARATOR);
    useEffect(() => {
        setQuery(paramQ);
        setTags(paramTagsKey ? paramTagsKey.split(TAGS_SEPARATOR) : []);
    }, [paramQ, paramTagsKey]);

    const debouncedQuery = useDebouncedValue(query.trim(), 350);
    const feed = useLivesFeed({ q: debouncedQuery, tag: tags, status: tab });
    // "Nothing found" for a search differs from "nobody is cooking yet".
    const filtered = debouncedQuery !== '' || tags.length > 0 || tab !== 'all';

    const tabs = useMemo(
        () => [
            { key: 'all' as const, label: t('watch.tab.all') },
            { key: 'live' as const, label: t('watch.tab.live') },
            { key: 'scheduled' as const, label: t('watch.tab.scheduled') },
        ],
        [t]
    );

    const openLive = useCallback(
        (live: LiveDTO) => router.push({ pathname: '/live-viewer', params: { roomId: live.room_id, roomName: live.title } } as never),
        [router]
    );

    const sections = groupByTag(feed.lives, t('common.other')).map(({ tagName, lives: items }) => ({
        key: tagName,
        element: (
            <TagCarousel
                title={tagName}
                subtitle={t('watch.contentCount', { count: items.length, plural: items.length > 1 ? 's' : '' })}
                lives={items}
                maxCardWidth={MAX_CARD_WIDTH}
                renderCard={(live, width) => <LiveTile live={live} width={width} userId={user?.id} onOpen={openLive} onDeleted={() => feed.remove(live.id)} />}
                testID={`section-${tagName}`}
            />
        ),
    }));

    const empty = filtered ? (
        <Card>
            <EmptyState icon="videocam-outline" title={t('watch.emptyTitle')} description={t('watch.emptyDesc')} testID="feed-empty" />
        </Card>
    ) : (
        <GoLiveIncentive />
    );

    return (
        <Screen edges={[]} testID="lives-screen">
            <LivesList
                feed={feed}
                sections={sections}
                header={
                    <ListHero
                        title={t('watch.heroTitle')}
                        description={t('watch.heroDesc')}
                        query={query}
                        onChangeQuery={setQuery}
                        searchPlaceholder={t('watch.searchPlaceholder')}
                        searchTestID="lives-search"
                        filterCount={tags.length}
                        onOpenFilters={() => setFiltersOpen(true)}
                    >
                        <SegmentedControl options={tabs} value={tab} onChange={setTab} accessibilityLabel={t('watch.filterStatusAria')} />
                    </ListHero>
                }
                empty={empty}
                errorTitle={t('watch.loadError')}
                loadingLabel={t('common.loading')}
                loadMoreLabel={t('watch.loadMore')}
                loadMoreErrorLabel={t('lives.loadMoreError')}
            />
            <FiltersSheet visible={filtersOpen} value={tags} onClose={() => setFiltersOpen(false)} onApply={setTags} />
        </Screen>
    );
}
