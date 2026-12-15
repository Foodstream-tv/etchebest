import type { LiveDTO } from '@/services/lives';

export type TagSection = { tagName: string; lives: LiveDTO[] };

/**
 * One section per tag, in the order the tags first appear; a live with several tags is in each of them, a live
 * without any goes to `otherLabel` (same grouping as the web lists).
 */
export function groupByTag(lives: readonly LiveDTO[], otherLabel: string): TagSection[] {
    const sections = new Map<string, LiveDTO[]>();
    for (const live of lives) {
        const names = live.tags?.length ? new Set(live.tags.map((tag) => tag.name)) : [otherLabel];
        for (const name of names) {
            const section = sections.get(name);
            if (section) section.push(live);
            else sections.set(name, [live]);
        }
    }
    return Array.from(sections, ([tagName, items]) => ({ tagName, lives: items }));
}
