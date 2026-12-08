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
export const PRINCIPAL_REPORTS = ['deliveries', 'products', 'insurance', 'accessories', 'discount', 'consultants', 'buyers', 'stock', 'outreach', 'market'] as const;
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

// --------------------------------------------------------------------------- insurance, accessories (shared cuts)

export interface Cuts<Row> {
  dealers: Row[];
  outlets: Row[];
  models: Row[];
  categories: Row[];
  customerTypes: Row[];
  priceBands: Row[];
  months: Row[];
  districts: Row[];
  consultants: Row[];
}

export interface InsuranceBlock {
  deals: number;
  inhouse: number;
  inhousePercent: number | null;
  outside: number;
  noPolicy: number;
  inhousePremium: number | null;
  typicalInhousePremium: number | null;
  typicalOutsidePremium: number | null;
  inhouseRate: number | null;
  outsideRate: number | null;
  lostPremium: number | null;
  expectedPercent: number | null;
  gapPolicies: number;
}
export type InsuranceRow = GroupRow & InsuranceBlock;
export interface DeliveredInsuranceInsight extends PrincipalEnvelope, Cuts<InsuranceRow> {
  basis: { deliveries: number; statementDeals: number; withoutStatement: number; thinBelow: number; consultantDeals: number; coversReadInhouse: number; coversReadOutside: number };
  network: InsuranceBlock;
  channels: { key: string; label: string; deals: number; inhouse: boolean }[];
  insurers: { insurer: string; inhouse: number; outside: number; premium: number | null }[];
  covers: { cover: string; inhousePercent: number | null; outsidePercent: number | null }[];
  statementCheck: { compared: number; equal: number; statementHigher: number; statementHigherAmount: number | null; typicalHigher: number | null; statementLower: number };
}

export interface AccessoriesBlock {
  deals: number;
  takers: number;
  attachPercent: number | null;
  none: number;
  amount: number;
  perDelivery: number | null;
  typicalOfTakers: number | null;
  percentOfPrice: number | null;
  expectedPerDelivery: number | null;
  gap: number | null;
  coveredByDiscount: number;
  coveredByDiscountPercent: number | null;
}
export type AccessoriesRow = GroupRow & AccessoriesBlock;
export interface AccessoriesInsight extends PrincipalEnvelope, Cuts<AccessoriesRow> {
  basis: { deliveries: number; statementDeals: number; withoutStatement: number; thinBelow: number; consultantDeals: number };
  network: AccessoriesBlock;
  valueBands: { band: string; deals: number }[];
  discount: {
    withAccessories: { deals: number; perCar: number | null };
    withoutAccessories: { deals: number; perCar: number | null };
    kitDiscountDeals: number;
    kitDiscount: number | null;
  };
  invoices: { takers: number; withInvoice: number; chargedNoInvoice: number; invoiceNoCharge: number; compared: number; agree: number; statementHigher: number; invoiceHigher: number };
  items: { journeysWithInvoice: number; lines: number; units: number; value: number; itemsSeen: number; topModels: string[];
    items: { label: string; lines: number; units: number; value: number; journeys: number; dealers: Record<string, number>; models: Record<string, number> }[] };
}

// --------------------------------------------------------------------------- who buys what

export interface BuyerProfile {
  deliveries: number;
  sharePercent: number | null;
  typicalAge: number | null;
  passengerPercent: number | null;
  commercialPercent: number | null;
  electricPercent: number | null;
  typicalExShowroom: number | null;
  statementDeals: number;
  financedPercent: number | null;
  inhouseInsurancePercent: number | null;
  accessoriesPerDelivery: number | null;
  extendedWarrantyPercent: number | null;
  discountPerCar: number | null;
  topModels: { model: string; deliveries: number }[];
}
export interface BuyerRow extends GroupRow {
  deliveries: number;
  typicalAge: number | null;
  bands: Record<string, number>;
  under36Percent: number | null;
  over45Percent: number | null;
  femalePercent: number | null;
}
export interface BuyersInsight extends PrincipalEnvelope {
  basis: { deliveries: number; individuals: number; notIndividuals: number; withAge: number; withoutAge: number; withGender: number; thinBelow: number };
  ageGroups: string[];
  network: BuyerProfile;
  groups: (BuyerProfile & { group: string })[];
  models: BuyerRow[];
  categories: BuyerRow[];
  dealers: BuyerRow[];
  outlets: BuyerRow[];
  genders: (BuyerProfile & { gender: string })[];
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
  /** Rupees per delivery with a statement: accessories billed, and everything charged with the car. */
  accessoriesPerDelivery: number | null;
  chargedPerDelivery: number | null;
  outscope: number;
}
export interface ConsultantsInsight extends PrincipalEnvelope {
  basis: {
    deliveries: number; named: number; notNamed: number; fromDms: number; fromForm: number; formAsDms: number;
    listedFrom: number; consultantsListed: number; consultantsWithFew: number; deliveriesWithFew: number;
  };
  products: ProductInfo[];
  network: ScopeBlock & { statementDeals: number; products: Record<string, number | null>; accessoriesPerDelivery: number | null; chargedPerDelivery: number | null };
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
  /** The state market against the year before, the maker inside it, each dealership inside the maker. */
  growth: GrowthBlock | null;
  /** District by district: the maker's share, and the dealerships' deliveries against its registrations. */
  territory: TerritoryBlock | null;
  sources: { month: string; segment: string; title: string; url: string }[];
}

export interface GrowthCompare {
  market: number; marketLastYear: number; marketYoyPercent: number | null;
  home: number; homeLastYear: number; homeYoyPercent: number | null;
  sharePercent: number | null; shareLastYearPercent: number | null; sharePoints: number | null;
}
export interface GrowthSegment {
  segment: string; label: string; totalLabel: string;
  market: Series; marketLastYear: Series; marketYoyPercent: Series;
  home: Series; homeLastYear: Series; homeYoyPercent: Series;
  sharePercent: Series; shareLastYearPercent: Series; sharePoints: Series;
  ytd: GrowthCompare;
  recent: GrowthCompare & { months: string[] };
  makers: { maker: string; home: boolean; units: number; lastYear: number; yoyPercent: number | null; sharePercent: number | null; sharePoints: number | null }[];
  electric: { units: number; lastYear: number; yoyPercent: number | null } | null;
}
export interface GrowthChange {
  from: string; to: string; units: [number, number]; dealerPercent: number; homePercent: number | null; marketPercent: number | null;
  /** The three parts of the dealership's change, in points of it: they add up to dealerPercent. */
  marketEffect: number; homeShareEffect: number; ownShareEffect: number;
}
export interface GrowthDealer {
  dealer: string; months: string[]; units: number[]; segments: { segment: string; units: number[] }[];
  /** The two records the month is counted from: deliveries in Verigence and the DMS delivery register. */
  verigence: number[]; register: (number | null)[]; fromRegister: boolean[];
  /** A month fit to compare: covered whole by the register, and not the month to date. */
  measured: boolean[];
  homeUnits: (number | null)[]; sharePercent: (number | null)[];
  changes: GrowthChange[];
  monthToDate: { month: string; throughDay: number; units: number; previousMonth: string | null; previousSameDays: number | null } | null;
}
export interface GrowthBlock {
  year: string; lastYear: string; months: string[]; through: string; monthToDate: string;
  segments: GrowthSegment[]; dealers: GrowthDealer[]; all: GrowthDealer | null;
}
export interface TerritorySide {
  market: number; home: number; sharePercent: number | null; homeLastYear: number | null; homeYoyPercent: number | null;
  marketYoyPercent: number | null; shareLastYearPercent: number | null; sharePoints: number | null; monthMarket: number; monthHome: number;
}
export interface TerritoryRow {
  district: string; offices: string[]; pv: TerritorySide; cv: TerritorySide; deliveries: number;
  dealers: { dealer: string; deliveries: number; pv: number; cv: number }[];
  monthHome: number; shareOfHomePercent: number | null;
}
export interface TerritoryBlock {
  year: string; month: string; months: string[]; homeMaker: string;
  state: { pv: TerritorySide; cv: TerritorySide };
  coverage: { deliveries: number; withDistrict: number };
  districts: TerritoryRow[];
}

export interface PrincipalByReport {
  deliveries: DeliveriesInsight;
  products: ProductsInsight;
  insurance: DeliveredInsuranceInsight;
  accessories: AccessoriesInsight;
  buyers: BuyersInsight;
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
