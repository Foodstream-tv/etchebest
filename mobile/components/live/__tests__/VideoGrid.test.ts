import { gridColumns } from '../VideoGrid';

describe('gridColumns', () => {
    it('stacks two people on an upright phone, and puts them side by side on a wide screen', () => {
        expect(gridColumns(2, 360, 600)).toBe(1);
        expect(gridColumns(2, 800, 360)).toBe(2);
    });

    it('uses a grid from four people on', () => {
        expect(gridColumns(4, 360, 600)).toBe(2);
        expect(gridColumns(6, 360, 600)).toBe(2);
    });

    it('stays at one column before the first layout', () => {
        expect(gridColumns(3, 0, 0)).toBe(1);
        expect(gridColumns(0, 360, 600)).toBe(1);
    });
});
