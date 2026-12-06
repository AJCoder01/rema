export type Category = 'food' | 'travel' | 'shopping' | 'bills' | 'other';
export type View = 'today' | 'decide' | 'bills' | 'activity';

export interface Plan {
  name: string;
  payday: number;
  cycleStart: string;
  endDate: string;
  openingPaise: number;
  reservePaise: number;
}

export interface Summary {
  balancePaise: number;
  availablePaise: number;
  protectedBillsPaise: number;
  billsSpentPaise: number;
  flexibleSpentPaise: number;
  reservePaise: number;
  heldPaise: number;
  spentPaise: number;
  spentTodayFlexiblePaise: number;
  dailyAllowancePaise: number;
  safeTodayPaise: number;
  tomorrowPacePaise: number;
  dailyAveragePaise: number;
  daysLeft: number;
  daysTotal: number;
  cycleEnded: boolean;
  shortfallPaise: number;
  reserveShortfallPaise: number;
}

export interface RunwayPoint {
  date: string;
  paise: number;
  projected: boolean;
}

export interface RecurringBill {
  id: string;
  title: string;
  amountPaise: number;
  dueDay: number;
  paidExpenseId: string | null;
}

export interface Expense {
  id: string;
  title: string;
  category: Category;
  amountPaise: number;
  date: string;
  decisionId?: string;
  billId?: string;
}

export interface Decision {
  id: string;
  title: string;
  category: Category;
  totalCostPaise: number;
  splitCount: number;
  yourSharePaise: number;
  extraPaise: number;
  date: string;
  status: 'planned' | 'recorded' | 'cancelled';
  actualPaise?: number;
}

export interface DecisionPreview {
  version: number;
  totalCostPaise: number;
  splitCount: number;
  yourSharePaise: number;
  extraPaise: number;
  totalPaise: number;
  safeTodayBeforePaise: number;
  safeTodayAfterPaise: number;
  dailyRateBeforePaise: number;
  dailyRateAfterPaise: number;
  remainingFlexiblePaise: number;
  shortfallPaise: number;
  verdict: 'comfortable' | 'tight' | 'stretch' | 'over';
  runwayBefore: RunwayPoint[];
  runwayAfter: RunwayPoint[];
}

export interface CycleArchive {
  id: string;
  name: string;
  cycleStart: string;
  endDate: string;
  openingPaise: number;
  spentPaise: number;
  billsSpentPaise: number;
  flexibleLeftPaise: number;
  reservePaise: number;
  expenseCount: number;
  closedOn: string;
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

export interface WorkspaceState extends WorkspaceIdentity {
  mode: 'personal';
  plan: Plan;
  summary: Summary;
  runway: RunwayPoint[];
  bills: RecurringBill[];
  decisions: Decision[];
  expenses: Expense[];
  cycles: CycleArchive[];
}

export type DaybookState = SetupState | WorkspaceState;
