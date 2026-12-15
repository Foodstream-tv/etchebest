import React from 'react';
import { Text, View } from 'react-native';

import FilterButton from '@/components/home/FilterButton';
import Card from '@/components/ui/Card';
import SearchBar from '@/components/ui/SearchBar';
import { makeStyles } from '@/contexts/ThemeContext';

type Props = {
    title: string;
    description: React.ReactNode;
    /** Buttons under the text */
    actions?: React.ReactNode;
    query: string;
    onChangeQuery: (value: string) => void;
    searchPlaceholder: string;
    searchTestID: string;
    filterCount: number;
    onOpenFilters: () => void;
    /** Extra controls under the search field (status tabs) */
    children?: React.ReactNode;
};

/** Top card of the Lives and Replays tabs (web): title, text, then the search field with the filter button. */
export default function ListHero({ title, description, actions, query, onChangeQuery, searchPlaceholder, searchTestID, filterCount, onOpenFilters, children }: Readonly<Props>) {
    const styles = useStyles();
    return (
        <Card style={styles.card}>
            <Text style={styles.title} accessibilityRole="header">
                {title}
            </Text>
            <Text style={styles.description}>{description}</Text>
            {actions ? <View style={styles.actions}>{actions}</View> : null}
            <View style={styles.search}>
                <SearchBar value={query} onChangeText={onChangeQuery} placeholder={searchPlaceholder} testID={searchTestID} style={styles.field} />
                <FilterButton count={filterCount} onPress={onOpenFilters} testID="list-filters" />
            </View>
            {children}
        </Card>
    );
}

const useStyles = makeStyles(({ colors, fonts }) => ({
    card: {
        marginTop: 16,
        marginBottom: 20,
        padding: 18,
        gap: 14,
    },
    title: {
        color: colors.text,
        fontSize: 28,
        lineHeight: 34,
        fontFamily: fonts.display,
        letterSpacing: -0.5,
    },
    description: {
        color: colors.muted,
        fontSize: 14,
        lineHeight: 22,
    },
    actions: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    search: {
        flexDirection: 'row',
        gap: 10,
    },
    field: {
        flex: 1,
    },
}));
