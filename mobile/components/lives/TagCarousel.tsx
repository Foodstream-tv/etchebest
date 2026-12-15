import React from 'react';
import { FlatList, Text, useWindowDimensions, View } from 'react-native';

import { makeStyles } from '@/contexts/ThemeContext';
import { LiveDTO } from '@/services/lives';

const PAGE_PADDING = 20;
const GAP = 16;

type Props = {
    title: string;
    subtitle?: string;
    lives: LiveDTO[];
    /** Widest card; a phone shows 85 % of its width so that the next card peeks in */
    maxCardWidth: number;
    /** First word of the title in italic (replays on the web) */
    italicStart?: boolean;
    renderCard: (live: LiveDTO, width: number) => React.ReactElement;
    testID?: string;
};

/** One row of cards scrolling sideways, card by card (web `WatchTagSection` / `ReplayCarouselSection`). */
export default function TagCarousel({ title, subtitle, lives, maxCardWidth, italicStart = false, renderCard, testID }: Readonly<Props>) {
    const styles = useStyles();
    const { width: windowWidth } = useWindowDimensions();
    const cardWidth = Math.min(maxCardWidth, Math.round((windowWidth - PAGE_PADDING * 2) * (lives.length > 1 ? 0.88 : 1)));
    const [firstWord, ...rest] = title.split(' ');

    return (
        <View testID={testID}>
            <View style={styles.header}>
                <Text style={styles.title} accessibilityRole="header">
                    {italicStart ? (
                        <>
                            <Text style={styles.italic}>{firstWord}</Text>
                            {rest.length > 0 ? ` ${rest.join(' ')}` : ''}
                        </>
                    ) : (
                        title
                    )}
                </Text>
                {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
            </View>
            <FlatList
                horizontal
                data={lives}
                keyExtractor={(live) => String(live.id)}
                renderItem={({ item }) => renderCard(item, cardWidth)}
                ItemSeparatorComponent={Separator}
                contentContainerStyle={styles.row}
                showsHorizontalScrollIndicator={false}
                snapToInterval={cardWidth + GAP}
                decelerationRate="fast"
                initialNumToRender={3}
                keyboardShouldPersistTaps="handled"
            />
        </View>
    );
}

function Separator() {
    return <View style={{ width: GAP }} />;
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    header: {
        paddingHorizontal: PAGE_PADDING,
        marginBottom: 12,
    },
    title: {
        color: colors.text,
        fontSize: 24,
        lineHeight: 30,
        fontFamily: fonts.display,
        letterSpacing: -0.3,
    },
    italic: {
        fontFamily: fonts.displayItalic,
    },
    subtitle: {
        marginTop: 2,
        color: colors.muted,
        fontSize: 13,
    },
    row: {
        paddingHorizontal: PAGE_PADDING,
    },
}));
