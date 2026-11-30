import { auditCoreRequest } from './client';
import type { CustomerMapData, GroupRow, InsightEnvelope, InsightFilters, ProductCell, ProductInfo } from './uc03Insights';
import { useSessionStore } from '../../store/sessionStore';

/**
 * Dealer principal view (product owner 2026-11-29): analytics on confirmed deliveries --
 * a Journey with its own vehicle's VIN / chassis number on file -- by delivery date.
 * Bookings appear on two reports only: the open bookings on `deliveries` and the DMS
 * bookings on `outreach`. The eight Analytics reports are left as they are.
 *
 * GET /p2/v1/tenants/{tenantId}/principal-insights/{report}?dealer_id=&outlet_id=&from=&to=
 */
export const PRINCIPAL_REPORTS = ['deliveries', 'products', 'discount', 'consultants', 'stock', 'outreach', 'market'] as const;
export type PrincipalReport = (typeof PRINCIPAL_REPORTS)[number];

export type PrincipalEnvelope = Omit<InsightEnvelope, 'report'> & { report: PrincipalReport };

// --------------------------------------------------------------------------- deliveries

export interface DeliveryBlock {
  deliveries: number;
  sharePercent: number | null;
  inscope: number;
  outscope: number;
  otherScope: number;
  withStatement: number;
  billedDeals: number;
  billedValue: number;
  typicalExShowroom: number | null;
  typicalDaysToDeliver: number | null;
  daysMeasuredOn: number;
  openBookings: number;
}
export type DeliveryRow = GroupRow & DeliveryBlock;
export interface DeliveriesInsight extends PrincipalEnvelope {
  basis: {
    deliveries: number; openBookings: number; thinBelow: number; withStatement: number; modelNotResolved: number;
    dealTypeNotSet: number; dateFromGatePass: number; dateFromRecord: number; dateFromStart: number;
  };
  network: DeliveryBlock;
  dealerNames: string[];
  months: { month: string; deliveries: number; openBookings: number; byDealer: Record<string, number> }[];
  customerTypes: { key: string; label: string; deliveries: number }[];
  daysToDeliverBands: { band: string; deals: number }[];
  dealers: DeliveryRow[];
  outlets: DeliveryRow[];
  models: DeliveryRow[];
  categories: DeliveryRow[];
}

// --------------------------------------------------------------------------- products

export type DeliveredProductCell = ProductCell & { perDelivery: number | null };
export interface DeliveredProductRow extends GroupRow {
  deals: number;
  products: Record<string, DeliveredProductCell>;
  perDelivery: number | null;
}
export interface ProductsInsight extends PrincipalEnvelope {
  basis: { deliveries: number; statementDeals: number; withoutStatement: number; thinBelow: number };
  products: ProductInfo[];
  network: { deals: number; products: Record<string, DeliveredProductCell>; perDelivery: number | null };
  insuranceChannels: { key: string; label: string; deals: number; inhouse: boolean }[];
  dealers: DeliveredProductRow[];
  outlets: DeliveredProductRow[];
  models: DeliveredProductRow[];
  scopes: DeliveredProductRow[];
}

// --------------------------------------------------------------------------- inscope against outscope

export interface ScopeBlock {
  deliveries: number;
  discounted: number;
  given: number | null;
  perCar: number | null;
  givenPercent: number | null;
  typical: number | null;
  excess: number | null;
  excessDeals: number;
  excessPerCar: number | null;
  excessDealsPercent: number | null;
  thin: boolean;
}
export interface ScopeSplit { deliveries: number; inscope: ScopeBlock; outscope: ScopeBlock; all: ScopeBlock; perCarGap: number | null }
export type ScopeRow = GroupRow & ScopeSplit;
export type AgeBandRow = ScopeBlock & { band: string };
export interface ScopeDiscountInsight extends PrincipalEnvelope {
  basis: { deliveries: number; billedDeliveries: number; withoutDealSheet: number; otherScope: number; thinBelow: number; oldStockDays: number };
  network: ScopeSplit;
  models: ScopeRow[];
  dealers: ScopeRow[];
  outlets: ScopeRow[];
  ageBands: AgeBandRow[];
  byDiscount: { key: string; label: string; inscope: number | null; outscope: number | null; other: number | null }[];
}

// --------------------------------------------------------------------------- sales consultants

export interface ConsultantRow {
  key: string;
  consultant: string;
  dealer: string;
  outlet: string;
  deliveries: number;
  topModel: string;
  billedDeliveries: number;
  given: number | null;
  perCar: number | null;
  givenPercent: number | null;
  index: number | null;
  aboveExpected: number | null;
  excess: number | null;
  excessDeals: number;
  statementDeals: number;
  products: Record<string, number | null>;
  outscope: number;
}
export interface ConsultantsInsight extends PrincipalEnvelope {
  basis: {
    deliveries: number; named: number; notNamed: number; fromDms: number; fromForm: number; formAsDms: number;
    listedFrom: number; consultantsListed: number; consultantsWithFew: number; deliveriesWithFew: number;
  };
  products: ProductInfo[];
  network: ScopeBlock & { statementDeals: number; products: Record<string, number | null> };
  consultants: ConsultantRow[];
}

// --------------------------------------------------------------------------- age of the stock delivered

export interface StockBlock {
  measured: number;
  averageAge: number | null;
  typicalAge: number | null;
  oldestAge: number | null;
  old: number;
  oldPercent: number | null;
  veryOld: number;
  bands: Record<string, number>;
  oldPerCar: number | null;
  freshPerCar: number | null;
  oldDiscount: number | null;
}
export type StockRow = GroupRow & StockBlock;
export interface OldVehicle {
  journeyId: string;
  reference: string | null;
  dealer: string;
  outlet: string;
  model: string;
  variant: string | null;
  ageDays: number;
  madeMonth: string | null;
  deliveryDate: string | null;
  dealType: string;
  given: number | null;
  consultant: string | null;
}
export interface StockInsight extends PrincipalEnvelope {
  basis: { deliveries: number; measured: number; notMeasured: number; oldStockDays: number; thinBelow: number };
  bandLabels: string[];
  network: StockBlock;
  dealers: StockRow[];
  outlets: StockRow[];
  models: StockRow[];
  discountByAge: AgeBandRow[];
  madeMonths: { month: string; vehicles: number }[];
  oldest: OldVehicle[];
}

// --------------------------------------------------------------------------- customer outreach (DMS)

export interface OutreachSplitRow {
  key: string;
  label: string;
  bookings: number;
  sharePercent: number | null;
  invoiced: number;
  invoicedPercent: number | null;
  cancelled: number;
  byDealer: Record<string, number>;
  thin: boolean;
}
export interface OutreachDistrictRow {
  key: string;
  label: string | null;
  bookings: number;
  invoiced: number;
  pins: number;
  byDealer: Record<string, number>;
  sharePercent: number | null;
  invoicedPercent: number | null;
  outlets: { outlet: string; bookings: number }[];
}
export interface OutreachPinRow {
  key: string;
  label: string;
  district: string | null;
  bookings: number;
  invoiced: number;
  invoicedPercent: number | null;
  localities: string[];
  byDealer: Record<string, number>;
}
export interface OutreachInsight extends PrincipalEnvelope {
  basis: {
    bookings: number; invoiced: number; cancelled: number; inVerigence: number; withPin: number; pinOnMap: number;
    withDistrict: number; pins: number; districts: number; firstBooking: string | null; lastBooking: string | null;
    dumpUpTo: string | null; kycCompared: number; kycSamePin: number; kycSameDistrict: number; thinBelow: number;
  };
  dealerNames: string[];
  districts: OutreachDistrictRow[];
  pins: OutreachPinRow[];
  sources: OutreachSplitRow[];
  enquiryTypes: OutreachSplitRow[];
  purchaseTypes: OutreachSplitRow[];
  financeBy: OutreachSplitRow[];
  fuels: OutreachSplitRow[];
  map: CustomerMapData;
  /** The same bookings placed by the PIN on the KYC papers of their Verigence file (boundaries and outlets are `map`'s). */
  kycMap?: Pick<CustomerMapData, 'cells' | 'localities' | 'offMap'> & { placed: number; noFile: number; noPin: number };
}

// --------------------------------------------------------------------------- the market

type Series = (number | null)[];
export interface MarketInsight extends PrincipalEnvelope {
  basis: {
    publishedMonths: string[]; deliveryMonths: string[]; monthsInBoth: string[]; latestPublished: string | null;
    homeMaker: string; geography: string; collectedOn: string; monthToDate: string | null; minUnits: number;
  };
  months: string[];
  industry: { segment: string; months: string[]; total: Series; makers: { maker: string; units: Series; share: Series }[] }[];
  home: {
    segment: string; maker: string; units: Series; changePercent: Series; sharePercent: Series; industry: Series;
    industryChangePercent: Series; dealerships: Series; dealershipsChangePercent: Series; perThousand: Series;
  }[];
  dealers: { dealer: string; segments: { segment: string; units: Series }[]; total: Series }[];
  /** The state the dealerships sell in: registrations by maker, and each dealership's deliveries against the maker's. */
  state: {
    geography: string; collectedOn: string; monthToDate: string | null; months: string[];
    source: { title: string; url: string };
    segments: {
      segment: string; label: string; totalLabel: string; total: Series; makers: { maker: string; units: Series }[];
      home: Series; homeSharePercent: Series; homeChangePercent: Series;
      dealers: { dealer: string; units: Series; sharePercent: Series }[];
      dealerships: Series; dealershipsSharePercent: Series;
    }[];
  } | null;
  sources: { month: string; segment: string; title: string; url: string }[];
}

export interface PrincipalByReport {
  deliveries: DeliveriesInsight;
  products: ProductsInsight;
  discount: ScopeDiscountInsight;
  consultants: ConsultantsInsight;
  stock: StockInsight;
  outreach: OutreachInsight;
  market: MarketInsight;
}

export async function getPrincipalInsight<R extends PrincipalReport>(
  tenantId: string,
  report: R,
  filters: InsightFilters = {},
  accessToken?: string,
): Promise<PrincipalByReport[R]> {
  const query = new URLSearchParams();
  if (filters.dealerId) query.set('dealer_id', filters.dealerId);
  if (filters.outletId) query.set('outlet_id', filters.outletId);
  if (filters.from) query.set('from', filters.from);
  if (filters.to) query.set('to', filters.to);
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return auditCoreRequest<PrincipalByReport[R]>(
    `/p2/v1/tenants/${encodeURIComponent(tenantId)}/principal-insights/${report}${suffix}`,
    { method: 'GET', accessToken: accessToken ?? useSessionStore.getState().accessToken ?? undefined, cache: 'no-store', timeoutMs: 45_000 },
  );
}
