export type ContentType = 'track' | 'car';

export type ContentCategory = 'Road' | 'Formula' | 'Oval' | 'GT';

export type OwnershipStatus = 'owned' | 'planned' | 'missing';

export type LicenseClass = 'R' | 'D' | 'C' | 'B' | 'A';

export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'MXN'
  | 'ARS'
  | 'CLP'
  | 'COP'
  | 'BRL'
  | 'PEN'
  | 'UYU'
  | 'GBP'
  | 'CAD';

export interface ContentItem {
  id: string;
  name: string;
  shortName: string;
  type: ContentType;
  price: number; // Official iRacing USD price (0 for base content, 11.95 or 14.95 standard)
  isBase: boolean;
  country?: string;
  category: ContentCategory;
}

export interface Driver {
  id: string;
  name: string;
  handle: string;
  color: string; // Hex accent for subtle initials avatar
  club40: boolean; // True if driver owns 40+ paid items (permanent 20% iRacing discount)
  currency?: CurrencyCode; // Driver's local display currency
  customExchangeRate?: number; // Optional override: local currency units per 1 USD
  taxRatePercent?: number; // Optional local tax / FX fee % (e.g. 21 for IVA or bank fee)
  notes?: string;
}

export interface ScheduleWeek {
  week: number; // sequential id within series
  startDate: string; // ISO YYYY-MM-DD
  trackId: string;
  carIds?: string[]; // Optional specific vehicles required/eligible for this race date
  layout?: string;
  notes?: string;
}

export interface RacingSeries {
  id: string;
  name: string;
  shortName: string;
  license: LicenseClass;
  category: 'GT' | 'Formula' | 'Road';
  participationCredit: number; // $4 for D/C, $7 for B/A
  carIds: string[]; // Eligible cars (owning at least 1 lets you race)
  weeks: ScheduleWeek[];
}

export interface SeasonPlan {
  schemaVersion: number;
  seasonName: string;
  teamName: string;
  updatedAt: string;
  updatedBy: string;
  githubRepoUrl?: string;
  currency: CurrencyCode;
  customRates?: Partial<Record<CurrencyCode, number>>;
  drivers: Driver[];
  catalog: ContentItem[];
  series: RacingSeries[];
  /**
   * Ownership map: ownership[driverId][contentId] = 'owned' | 'planned' | 'missing'
   * If omitted for a paid item, defaults to 'missing'. Base content is always treated as owned.
   */
  ownership: Record<string, Record<string, OwnershipStatus>>;
}

export interface DriverCostSummary {
  driver: Driver;
  ownedCount: number;
  plannedItems: ContentItem[];
  missingItems: ContentItem[];
  plannedSubtotal: number;
  plannedDiscountRate: number; // 0, 0.10, 0.15, 0.20
  plannedDiscountAmount: number;
  plannedTotal: number;
  missingSubtotal: number;
  missingCombinedTotal: number; // If they bought both planned + missing together
  missingCombinedDiscountRate: number;
  readyWeeksOwnedOnly: number;
  readyWeeksWithPlanned: number;
  earnsCreditOwned: boolean;
  earnsCreditWithPlanned: boolean;
  nextDiscountTip: string | null;
}
