export type ShopCurrencyKind = 'sini' | 'rekebot';

export interface ShopPackage {
  id: string;
  kind: ShopCurrencyKind;
  amount: number;
  starsPrice: number;
  title: string;
}

export const SHOP_PACKAGES: readonly ShopPackage[] = [
  // Sini Packs
  {
    id: 'sini_500',
    kind: 'sini',
    amount: 500,
    starsPrice: 20,
    title: '500 Sini',
  },
  {
    id: 'sini_1000',
    kind: 'sini',
    amount: 1000,
    starsPrice: 35,
    title: '1,000 Sini',
  },
  {
    id: 'sini_2000',
    kind: 'sini',
    amount: 2000,
    starsPrice: 60,
    title: '2,000 Sini',
  },
  {
    id: 'sini_4000',
    kind: 'sini',
    amount: 4000,
    starsPrice: 100,
    title: '4,000 Sini',
  },
  {
    id: 'sini_8000',
    kind: 'sini',
    amount: 8000,
    starsPrice: 170,
    title: '8,000 Sini',
  },
  // Rekebot Packs
  {
    id: 'rekebot_5',
    kind: 'rekebot',
    amount: 5,
    starsPrice: 50,
    title: '5 Rekebots',
  },
  {
    id: 'rekebot_10',
    kind: 'rekebot',
    amount: 10,
    starsPrice: 90,
    title: '10 Rekebots',
  },
  {
    id: 'rekebot_20',
    kind: 'rekebot',
    amount: 20,
    starsPrice: 160,
    title: '20 Rekebots',
  },
  {
    id: 'rekebot_40',
    kind: 'rekebot',
    amount: 40,
    starsPrice: 290,
    title: '40 Rekebots',
  },
  {
    id: 'rekebot_80',
    kind: 'rekebot',
    amount: 80,
    starsPrice: 540,
    title: '80 Rekebots',
  },
];

export const SINI_SHOP_PACKAGES: readonly ShopPackage[] = SHOP_PACKAGES.filter(
  (p) => p.kind === 'sini',
);

export const REKEBOT_SHOP_PACKAGES: readonly ShopPackage[] = SHOP_PACKAGES.filter(
  (p) => p.kind === 'rekebot',
);

export function getShopPackageById(id: string): ShopPackage | undefined {
  return SHOP_PACKAGES.find((p) => p.id === id);
}

export function isValidTelegramInvoiceUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 't.me';
  } catch {
    return false;
  }
}
