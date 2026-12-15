/** Catalogue of the web shop (front-web/src/app/(app)/shop): demo products, there is no shop API yet. */

export type ShopCategoryKey = 'ustensiles' | 'live' | 'food';

export type Product = {
    id: string;
    name: string;
    /** Euros */
    price: number;
    image: string;
    category: string;
};

type ShopCategory = {
    key: ShopCategoryKey;
    /** Card of the shop home */
    cardTitleKey: 'shop.cat.utensils' | 'shop.cat.liveGear' | 'shop.cat.food';
    cardDescKey: 'shop.cat.utensilsDesc' | 'shop.cat.liveGearDesc' | 'shop.cat.foodDesc';
    /** Category page */
    titleKey: 'shop.utensils.title' | 'shop.liveGear.title' | 'shop.food.title';
    descKey: 'shop.utensils.desc' | 'shop.liveGear.desc' | 'shop.food.desc';
    image: string;
    products: readonly Product[];
};

const photo = (id: string, width: number) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${width}&q=80`;

const product = (category: string) => (id: string, name: string, price: number, photoId: string): Product => ({
    id,
    name,
    price,
    image: photo(photoId, 900),
    category,
});

const utensil = product('Ustensiles');
const gear = product('Live');
const food = product('Nourriture');

export const SHOP_CATEGORIES: readonly ShopCategory[] = [
    {
        key: 'ustensiles',
        cardTitleKey: 'shop.cat.utensils',
        cardDescKey: 'shop.cat.utensilsDesc',
        titleKey: 'shop.utensils.title',
        descKey: 'shop.utensils.desc',
        image: photo('1514986888952-8cd320577b68', 1400),
        products: [
            utensil('u1', 'Couteau de chef japonais', 69, '1593618998160-e34014e67546'),
            utensil('u2', 'Planche à découper en acacia', 35, '1590794056226-79ef3a8147e1'),
            utensil('u3', 'Set spatules & pinces silicone', 22, '1556911220-bff31c812dba'),
            utensil('u4', 'Poêle inox professionnelle', 54, '1584269600464-37b1b58a9fe7'),
        ],
    },
    {
        key: 'live',
        cardTitleKey: 'shop.cat.liveGear',
        cardDescKey: 'shop.cat.liveGearDesc',
        titleKey: 'shop.liveGear.title',
        descKey: 'shop.liveGear.desc',
        image: photo('1492691527719-9d1e07e534b4', 1400),
        products: [
            gear('l1', 'Support smartphone orientable', 29, '1586105251261-72a756497a11'),
            gear('l2', 'Ring light LED studio', 45, '1516035069371-29a1b244cc32'),
            gear('l3', 'Micro cravate sans fil', 59, '1590658268037-6bf12165a8df'),
            gear('l4', 'Trépied flexible cuisine', 34, '1527011046414-4781f1f94f8c'),
        ],
    },
    {
        key: 'food',
        cardTitleKey: 'shop.cat.food',
        cardDescKey: 'shop.cat.foodDesc',
        titleKey: 'shop.food.title',
        descKey: 'shop.food.desc',
        image: photo('1504674900247-0877df9cc836', 1400),
        products: [
            food('n1', 'Kit sushi maison', 19, '1579871494447-9811cf80d66c'),
            food('n2', 'Épices BBQ premium', 15, '1509440159596-0249088772ff'),
            food('n3', 'Pack ramen japonais', 12, '1617093727343-374698b1b08d'),
            food('n4', 'Box ingrédients découverte', 27, '1542838132-92c53300491e'),
        ],
    },
];

export function findCategory(key: string | undefined): ShopCategory | undefined {
    return SHOP_CATEGORIES.find((category) => category.key === key);
}

export function findProduct(id: string): Product | undefined {
    return SHOP_CATEGORIES.flatMap((category) => category.products).find((item) => item.id === id);
}

/** Same writing as the web, in both languages: `69.00 €`. */
export function formatPrice(price: number): string {
    return `${price.toFixed(2)} €`;
}
