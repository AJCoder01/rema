export type Unit = 'g' | 'ml' | 'pcs';

export interface BasketItem {
  id: string;
  name: string;
  unit: Unit;
  quantity: number;
  allowedBrands: string[];
  pantryItemId: string | null;
  pantryName: string | null;
  pantryUsed: number;
  needed: number;
}

export interface Offer {
  id: string;
  itemId: string;
  brand: string;
  packSize: number;
  pricePaise: number;
  availablePacks: number | null;
  observedOn: string;
  variantId: string | null;
}

export interface Store {
  id: string;
  name: string;
  locality: string;
  feePaise: number | null;
  feeObservedOn: string;
  merchantHost: string | null;
  offers: Offer[];
}

export interface Pack extends Pick<Offer, 'brand' | 'packSize' | 'pricePaise' | 'observedOn' | 'variantId'> {
  offerId: string;
  count: number;
}

export interface PriceLine {
  itemId: string;
  name: string;
  unit: Unit;
  needed: number;
  purchased: number;
  costPaise: number | null;
  issue: string | null;
  packs: Pack[];
}

interface Quote {
  storeId: string;
  storeName: string;
  locality: string;
  feeObservedOn: string;
  subtotalPaise: number;
}

export interface CompleteQuote extends Quote {
  lines: (PriceLine & { costPaise: number; issue: null })[];
  feePaise: number;
  totalPaise: number;
}

export type Comparison = {
  matchedCount: number;
  reasons: string[];
} & (
  | (CompleteQuote & { eligible: true; remainingGroceryPaise: number })
  | (Quote & {
      eligible: false;
      lines: PriceLine[];
      feePaise: number | null;
      totalPaise: null;
      remainingGroceryPaise: null;
    })
);

export interface Cart extends CompleteQuote {
  createdOn: string;
  merchantHost: string | null;
  handoffUrl: string | null;
  current: boolean;
}

export interface BasketView {
  fundedGroceryPaise: number;
  items: BasketItem[];
  stores: Store[];
  comparisons: Comparison[];
  comparableStoreCount: number;
  lowestStoreIds: string[];
  quoteDays: number;
  cart: Cart | null;
}
