import type { BasketView } from './basket/types';

export type Category = 'outing' | 'grocery' | 'bills' | 'other';
export type View = 'today' | 'outings' | 'pantry' | 'basket' | 'activity';

export interface Plan {
  name: string;
  locality: string;
  endDate: string;
  openingPaise: number;
  groceryPaise: number;
  billsPaise: number;
  reservePaise: number;
  proteinGoalG: number | null;
}
export interface Summary {
  balancePaise: number;
  availablePaise: number;
  groceryLeftPaise: number;
  billsLeftPaise: number;
  reservePaise: number;
  heldPaise: number;
  spentPaise: number;
  daysLeft: number;
  shortfallPaise: number;
  reserveShortfallPaise: number;
}
export interface Expense {
  id: string;
  title: string;
  category: Category;
  amountPaise: number;
  date: string;
  outingId?: string;
}
export interface Outing {
  id: string;
  title: string;
  venue: string;
  foodPaise: number;
  travelPaise: number;
  date: string;
  status: 'planned' | 'recorded' | 'cancelled';
  actualPaise?: number;
}
export interface PantryItem {
  id: string;
  name: string;
  quantityG: number;
  servingG: number;
  proteinPer100G: number | null;
}
interface WorkspaceIdentity {
  workspaceId: string;
  version: number;
  today: string;
}
export interface SetupState extends WorkspaceIdentity {
  mode: 'setup';
  hasPreviousData: boolean;
}
export type DaybookState = SetupState | WorkspaceState;
export interface WorkspaceState extends WorkspaceIdentity {
  mode: 'personal';
  plan: Plan;
  summary: Summary;
  expenses: Expense[];
  outings: Outing[];
  pantry: PantryItem[];
  consumption: {
    id: string;
    pantryItemId: string;
    name: string;
    quantityG: number;
    proteinG: number | null;
    date: string;
  }[];
  nutritionToday: { knownProteinG: number; unknownPortions: number };
  basket: BasketView;
}
