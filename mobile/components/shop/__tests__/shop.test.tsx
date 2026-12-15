import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';

import ShopCategoryScreen from '@/app/(tabs)/shop/[category]';
import ShopScreen from '@/app/(tabs)/shop/index';
import { SHOP_CATEGORIES } from '@/constants/shop';
import { CART_STORAGE_KEY, CartProvider, parseCart } from '@/contexts/CartContext';
import { storage } from '@/services/storage';
import { renderWithProviders } from '@/test-utils/render';

import CartButton from '../CartButton';
import CartSheet from '../CartSheet';

const { __mockRouter: router } = jest.requireMock('expo-router');
const params = useLocalSearchParams as jest.Mock;

jest.mock('react-native-safe-area-context', () => ({
    ...jest.requireActual('react-native-safe-area-context'),
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('@/services/storage', () => {
    const service = { getItem: jest.fn(() => Promise.resolve(null)), setItem: jest.fn(() => Promise.resolve()), removeItem: jest.fn() };
    return { __esModule: true, default: service, storage: service };
});
const mockedStorage = storage as unknown as { getItem: jest.Mock; setItem: jest.Mock };

async function renderCategory() {
    const view = renderWithProviders(
        <CartProvider>
            <ShopCategoryScreen />
            <CartButton />
            <CartSheet />
        </CartProvider>
    );
    await act(async () => {});
    return view;
}

describe('shop', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockedStorage.getItem.mockResolvedValue(null);
        params.mockReturnValue({ category: 'ustensiles' });
    });

    it('lists the three categories of the web', () => {
        const { getByTestId } = renderWithProviders(<ShopScreen />);
        fireEvent.press(getByTestId('shop-category-food'));
        expect(router.push).toHaveBeenCalledWith('/shop/food');
        expect(SHOP_CATEGORIES.map((category) => category.products.length)).toEqual([4, 4, 4]);
    });

    it('adds products, changes quantities, removes and clears, with the right total', async () => {
        const { getByTestId, getByText, queryByTestId } = await renderCategory();

        fireEvent.press(getByTestId('add-u1'));
        // adding opens the cart, like the web
        expect(getByText('1 article')).toBeTruthy();
        fireEvent.press(getByTestId('cart-increase-u1'));
        fireEvent.press(getByTestId('add-u2'));
        expect(getByTestId('cart-total').props.children).toBe('173.00 €');
        expect(getByTestId('cart-open').props.accessibilityLabel).toBe('Ouvrir le panier, 3 articles');
        expect(mockedStorage.setItem).toHaveBeenLastCalledWith(CART_STORAGE_KEY, '[{"id":"u1","quantity":2},{"id":"u2","quantity":1}]');

        fireEvent.press(getByTestId('cart-decrease-u2'));
        expect(queryByTestId('cart-item-u2')).toBeNull();
        fireEvent.press(getByTestId('cart-clear'));
        expect(getByTestId('cart-empty')).toBeTruthy();
        expect(getByTestId('cart-total').props.children).toBe('0.00 €');
    });

    it('finds the cart of the last visit', async () => {
        mockedStorage.getItem.mockImplementation((key: string) => Promise.resolve(key === CART_STORAGE_KEY ? '[{"id":"u3","quantity":2}]' : null));
        const { getByTestId } = await renderCategory();
        await waitFor(() => expect(getByTestId('cart-open').props.accessibilityLabel).toBe('Ouvrir le panier, 2 articles'));
    });

    it('explains an unknown category instead of showing an empty page', async () => {
        params.mockReturnValue({ category: 'nope' });
        const { getByTestId, getByText } = await renderCategory();
        expect(getByTestId('shop-category-unknown')).toBeTruthy();
        fireEvent.press(getByText('Retour à la boutique'));
        expect(router.replace).toHaveBeenCalledWith('/shop');
    });

    it('drops damaged or unknown lines of a stored cart', () => {
        expect(parseCart('not json')).toEqual([]);
        expect(parseCart('{"id":"u1"}')).toEqual([]);
        expect(parseCart('[null,{"id":"gone","quantity":1},{"id":"u1","quantity":-1},{"id":"u2","quantity":500}]')).toEqual([{ id: 'u2', quantity: 99 }]);
    });
});
