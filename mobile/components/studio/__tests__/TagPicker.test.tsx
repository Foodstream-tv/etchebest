import React, { useState } from 'react';

import { fireEvent, renderWithProviders } from '@/test-utils/render';

import TagPicker from '../TagPicker';

function Picker({ initial = [] }: { initial?: string[] }) {
    const [tags, setTags] = useState(initial);
    return <TagPicker tags={tags} onChange={setTags} />;
}

describe('TagPicker', () => {
    it('toggles suggested tags and adds free ones once', () => {
        const view = renderWithProviders(<Picker />);
        ['Italien', 'Français'].forEach((tag) => fireEvent.press(view.getByTestId(`tag-${tag}`)));
        expect(view.getByText('2/10 tags')).toBeTruthy();

        fireEvent.changeText(view.getByTestId('custom-tag-input'), '  Fait   minute ');
        fireEvent.press(view.getByTestId('custom-tag-add'));
        expect(view.getByTestId('selected-tag-Fait minute')).toBeTruthy();

        fireEvent.changeText(view.getByTestId('custom-tag-input'), 'fait minute');
        fireEvent.press(view.getByTestId('custom-tag-add'));
        expect(view.getByText('3/10 tags')).toBeTruthy();

        fireEvent.press(view.getByTestId('selected-tag-Italien'));
        expect(view.getByText('2/10 tags')).toBeTruthy();
    });

    it('stops at 10 tags, says so, and keeps what was typed', () => {
        const view = renderWithProviders(<Picker initial={Array.from({ length: 10 }, (_, i) => `t${i}`)} />);
        fireEvent.changeText(view.getByTestId('custom-tag-input'), 'Un de trop');
        fireEvent.press(view.getByTestId('custom-tag-add'));
        expect(view.getByText('Tu peux choisir 10 tags au maximum.')).toBeTruthy();
        expect(view.getByTestId('custom-tag-input').props.value).toBe('Un de trop');

        fireEvent.press(view.getByTestId('selected-tag-t0'));
        expect(view.queryByText('Tu peux choisir 10 tags au maximum.')).toBeNull();
    });

    it('opens one category at a time and keeps the tags of the others', () => {
        const view = renderWithProviders(<Picker />);
        fireEvent.press(view.getByTestId('tag-Italien'));
        fireEvent.press(view.getByTestId('tag-group-studio.go.tagGroup.dish'));
        expect(view.queryByTestId('tag-Italien')).toBeNull();
        expect(view.getByTestId('tag-Vegan')).toBeTruthy();
        expect(view.getByTestId('selected-tag-Italien')).toBeTruthy();
    });
});
