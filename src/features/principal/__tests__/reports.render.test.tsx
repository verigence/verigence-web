import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { principalReportFromParam, PRINCIPAL_REPORT_INFO } from '../principalCatalog';
import AccessoriesReport from '../reports/AccessoriesReport';
import AddonsReport from '../reports/AddonsReport';
import BuyersReport from '../reports/BuyersReport';
import ConsultantsReport from '../reports/ConsultantsReport';
import InsuranceReport from '../reports/InsuranceReport';
import DeliveriesReport from '../reports/DeliveriesReport';
import MarketReport from '../reports/MarketReport';
import OutreachReport from '../reports/OutreachReport';
import ProductsReport from '../reports/ProductsReport';
import ScopeDiscountReport from '../reports/ScopeDiscountReport';
import StockReport from '../reports/StockReport';
import { PRINCIPAL_REPORTS } from '../../../services/audit-core/uc03PrincipalInsights';
import type {
  AccessoriesBlock, AccessoriesInsight, AddonCell, AddonsInsight, BuyerProfile, BuyersInsight, DeliveredInsuranceInsight, InsuranceBlock,
  ConsultantsInsight, DeliveriesInsight, DeliveryBlock, MarketInsight, OutreachInsight, PrincipalEnvelope, ProductsInsight, ScopeBlock,
  ScopeDiscountInsight, StockBlock, StockInsight,
} from '../../../services/audit-core/uc03PrincipalInsights';

const render = (element: ReactElement) => renderToString(<MemoryRouter>{element}</MemoryRouter>);
/** The words a reader sees, without the markup between them. */
const words = (html: string) => html.replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

const envelope = <R extends PrincipalEnvelope['report']>(report: R) => ({
  report, asOfUtc: '2026-11-29T12:00:00+00:00',
  filters: { dealerId: null, outletId: null, from: null, to: null, dateBasis: 'Delivery date' },
  scope: { projectWide: true, dealers: [] }, period: { first: '2026-10-01', last: '2026-11-28' }, notes: ['How it is read.'],
});

const delivery = (over: Partial<DeliveryBlock> = {}): DeliveryBlock => ({
  deliveries: 1563, sharePercent: 100, inscope: 1348, outscope: 188, otherScope: 27, withStatement: 1531, billedDeals: 1455,
  billedValue: 1_997_428_638, typicalExShowroom: 1_069_500, typicalDaysToDeliver: 16, daysMeasuredOn: 1428, openBookings: 1256, ...over,
});
const deliveries: DeliveriesInsight = {
  ...envelope('deliveries'),
  basis: { deliveries: 1563, openBookings: 1256, thinBelow: 5, withStatement: 1531, modelNotResolved: 126, dealTypeNotSet: 27,
    dateFromGatePass: 1189, dateFromDms: 120, dateFromNdc: 0, dateFromRecord: 1, dateFromStart: 373 },
  network: delivery(), dealerNames: ['Dealer A', 'Dealer B'],
  months: [{ month: '2026-10', deliveries: 679, openBookings: 388, byDealer: { 'Dealer A': 400, 'Dealer B': 279 } },
    { month: '2026-11', deliveries: 883, openBookings: 861, byDealer: { 'Dealer A': 480, 'Dealer B': 403 } }],
  customerTypes: [{ key: 'INDIVIDUAL', label: 'Individual', deliveries: 1133 }, { key: 'CORPORATE', label: 'Corporate', deliveries: 407 }],
  daysToDeliverBands: [{ band: 'Within 7 days', deals: 313 }, { band: '8–15 days', deals: 384 }],
  dealers: [{ key: 'a', label: 'Dealer A', parent: null, thin: false, ...delivery({ deliveries: 880, openBookings: 700 }) }],
  outlets: [{ key: 'o', label: 'Dealer A - Town', parent: 'Dealer A', thin: false, ...delivery({ deliveries: 500, openBookings: 300 }) }],
  models: [{ key: 'SUV', label: 'SUV', parent: 'PV', thin: false, ...delivery({ deliveries: 370, openBookings: 161 }) }],
  categories: [{ key: 'PV', label: 'PV', parent: null, thin: false, ...delivery({ deliveries: 824 }) }],
};

const cell = (percent: number, count: number, perDelivery: number | null) => ({ count, percent, amount: null, typical: 2000, perDelivery });
const productSet = { finance: cell(88.8, 1359, null), insurance: cell(67.2, 1029, 37102), rsa: cell(28.2, 432, 725) };
const products: ProductsInsight = {
  ...envelope('products'),
  basis: { deliveries: 1563, statementDeals: 1531, withoutStatement: 32, thinBelow: 10 },
  products: [{ key: 'finance', label: 'Finance', how: '' }, { key: 'insurance', label: 'In-house insurance', how: '' }, { key: 'rsa', label: 'RSA', how: '' }],
  network: { deals: 1531, products: productSet, perDelivery: 57374 },
  insuranceChannels: [{ key: 'INHOUSE', label: 'In-house', deals: 967, inhouse: true },
    { key: 'OUTSIDE', label: 'Outside', deals: 325, inhouse: false }],
  dealers: [{ key: 'a', label: 'Dealer A', parent: null, thin: false, deals: 661, products: productSet, perDelivery: 56605 }],
  outlets: [{ key: 'o', label: 'Dealer A - Town', parent: 'Dealer A', thin: false, deals: 300, products: productSet, perDelivery: 60000 }],
  models: [], scopes: [],
};

const side = (over: Partial<ScopeBlock> = {}): ScopeBlock => ({
  deliveries: 1322, discounted: 925, given: 27_942_789, perCar: 21137, givenPercent: 1.62, typical: 25000, excess: 1_164_855,
  excessDeals: 171, excessPerCar: 881, excessDealsPercent: 12.9, thin: false, ...over,
});
const outside = side({ deliveries: 184, given: 5_901_931, perCar: 32076, givenPercent: 2.34, excess: 303_280, excessDeals: 34, excessPerCar: 1648, excessDealsPercent: 18.5 });
const split = { deliveries: 1531, inscope: side(), outscope: outside, all: side({ deliveries: 1531 }), perCarGap: 10939 };
const discount: ScopeDiscountInsight = {
  ...envelope('discount'),
  basis: { deliveries: 1563, billedDeliveries: 1531, withoutDealSheet: 32, otherScope: 25, thinBelow: 5, oldStockDays: 90 },
  network: split,
  models: [{ key: 'SUV', label: 'SUV', parent: 'PV', ...split, inscope: side({ deliveries: 168, perCar: 32105 }),
    outscope: side({ deliveries: 4, perCar: 44521, thin: true, excess: 140000, excessDeals: 8 }), perCarGap: 12416 }],
  dealers: [{ key: 'a', label: 'Dealer A', parent: null, ...split }], outlets: [],
  ageBands: [{ band: '0–30 days', ...side({ deliveries: 470, perCar: 20638 }) }, { band: '90–179 days', ...side({ deliveries: 119, perCar: 35864 }) }],
  byDiscount: [{ key: 'CASH_DISCOUNT', label: 'Dealer cash / additional discount', inscope: 5_253_635, outscope: 1_253_683, other: 0 }],
};

const consultants: ConsultantsInsight = {
  ...envelope('consultants'),
  basis: { deliveries: 1563, named: 1433, notNamed: 130, fromDms: 602, fromForm: 757, formAsDms: 74, listedFrom: 5,
    consultantsListed: 1, consultantsWithFew: 348, deliveriesWithFew: 582 },
  products: products.products,
  network: { ...side({ deliveries: 1531, perCar: 22213, givenPercent: 1.69 }), statementDeals: 1531, products: { finance: 88.8, insurance: 67.2, rsa: 28.2 },
    accessoriesPerDelivery: 16973, chargedPerDelivery: 61240 },
  consultants: [{ key: 'a|ASHA ROUT', consultant: 'Asha Rout', dealer: 'Dealer A', outlet: 'Dealer A - Town', deliveries: 24, topModel: 'SUV',
    billedDeliveries: 24, given: 720000, perCar: 30000, givenPercent: 2.9, index: 1.42, aboveExpected: 213000, excess: 67900, excessDeals: 6,
    statementDeals: 24, products: { finance: 91.7, insurance: 58.3, rsa: 25 }, accessoriesPerDelivery: 21450, chargedPerDelivery: 58300, outscope: 3 }],
};

const stockBlock = (over: Partial<StockBlock> = {}): StockBlock => ({
  measured: 1506, averageAge: 51, typicalAge: 43, oldestAge: 852, old: 137, oldPercent: 9.1, veryOld: 16,
  bands: { '0–30 days': 476, '31–60 days': 735, '61–89 days': 158, '90–179 days': 121, '180 days and above': 16 },
  oldPerCar: 36939, freshPerCar: 21187, oldDiscount: 4_950_000, ...over,
});
const stock: StockInsight = {
  ...envelope('stock'),
  basis: { deliveries: 1563, measured: 1506, notMeasured: 57, oldStockDays: 90, thinBelow: 10 },
  bandLabels: ['0–30 days', '31–60 days', '61–89 days', '90–179 days', '180 days and above'],
  network: stockBlock(),
  dealers: [{ key: 'a', label: 'Dealer A', parent: null, thin: false, ...stockBlock({ measured: 664, old: 62, oldPercent: 9.3, veryOld: 9 }) }],
  outlets: [{ key: 'o', label: 'Dealer A - Town', parent: 'Dealer A', thin: false, ...stockBlock({ measured: 300, old: 30, oldPercent: 10, veryOld: 4 }) }],
  models: [{ key: 'SUV', label: 'SUV', parent: 'PV', thin: false, ...stockBlock({ measured: 207, old: 35, oldPercent: 16.9, veryOld: 3 }) }],
  discountByAge: discount.ageBands,
  madeMonths: [{ month: '2026-09', vehicles: 629 }, { month: '2026-10', vehicles: 542 }],
  oldest: [{ journeyId: 'j1', reference: 'DLA-TW-261101-004', dealer: 'Dealer A', outlet: 'Dealer A - Town', model: 'SUV', variant: 'Top',
    ageDays: 507, madeMonth: '2025-06', deliveryDate: '2026-11-20', dealType: 'Outscope', given: 240000, consultant: 'Asha Rout' }],
};

const market: MarketInsight = {
  ...envelope('market'),
  basis: { publishedMonths: ['2026-09', '2026-10'], deliveryMonths: ['2026-10', '2026-11'], monthsInBoth: ['2026-10'], latestPublished: '2026-10',
    homeMaker: 'Mahindra & Mahindra', geography: 'India', collectedOn: '2026-11-29', monthToDate: '2026-11', minUnits: 50 },
  months: ['2026-09', '2026-10', '2026-11'],
  industry: [{ segment: 'PV', months: ['2026-09', '2026-10'], total: [427213, 507768],
    makers: [{ maker: 'Maruti Suzuki', units: [169132, 211996], share: [39.59, 41.75] }, { maker: 'Mahindra & Mahindra', units: [57343, 64982], share: [13.42, 12.8] }] }],
  home: [{ segment: 'PV', maker: 'Mahindra & Mahindra', units: [57343, 64982, null], changePercent: [null, 13.3, null], sharePercent: [13.42, 12.8, null],
    industry: [427213, 507768, null], industryChangePercent: [null, 18.9, null], dealerships: [null, 392, 522], dealershipsChangePercent: [null, null, 33.2],
    perThousand: [null, 6.03, null] }],
  dealers: [{ dealer: 'Dealer A', segments: [{ segment: 'PV', units: [null, 179, 204] }], total: [null, 325, 347] }],
  state: { geography: 'Odisha', collectedOn: '2026-11-29', monthToDate: '2026-11', months: ['2026-10', '2026-11'],
    source: { title: 'VAHAN, Odisha, Maker by Month', url: 'https://example.org/vahan' },
    segments: [{ segment: 'PV', label: 'Cars and SUVs', totalLabel: 'Ten makers', total: [11059, 7406],
      makers: [{ maker: 'Maruti Suzuki', units: [4545, 2622] }, { maker: 'Mahindra & Mahindra', units: [1515, 997] }],
      home: [1515, 997], homeSharePercent: [13.7, 13.5], homeChangePercent: [null, -34.2],
      dealers: [{ dealer: 'Dealer A', units: [179, 204], sharePercent: [11.8, 20.5] }], dealerships: [392, 522], dealershipsSharePercent: [25.9, 52.4] }] },
  growth: {
    year: '2026', lastYear: '2025', months: ['2026-10', '2026-11'], through: '2026-11', monthToDate: '2026-12',
    segments: [{
      segment: 'PV', label: 'Cars and SUVs', totalLabel: 'The car makers listed',
      market: [11188, 8232], marketLastYear: [11429, 7405], marketYoyPercent: [-2.1, 11.2],
      home: [1515, 1071], homeLastYear: [1532, 1167], homeYoyPercent: [-1.1, -8.2],
      sharePercent: [13.5, 13.0], shareLastYearPercent: [13.4, 15.8], sharePoints: [0.1, -2.8],
      ytd: { market: 86889, marketLastYear: 73277, marketYoyPercent: 18.6, home: 12377, homeLastYear: 10114, homeYoyPercent: 22.4,
        sharePercent: 14.2, shareLastYearPercent: 13.8, sharePoints: 0.4 },
      recent: { months: ['2026-09', '2026-10', '2026-11'], market: 27483, marketLastYear: 25161, marketYoyPercent: 9.2, home: 3732, homeLastYear: 3743,
        homeYoyPercent: -0.3, sharePercent: 13.6, shareLastYearPercent: 14.9, sharePoints: -1.3 },
      makers: [{ maker: 'Tata Motors', home: false, units: 14444, lastYear: 10945, yoyPercent: 32.0, sharePercent: 16.6, sharePoints: 1.7 },
        { maker: 'Mahindra & Mahindra', home: true, units: 12377, lastYear: 10114, yoyPercent: 22.4, sharePercent: 14.2, sharePoints: 0.4 }],
      electric: { units: 1317, lastYear: 552, yoyPercent: 138.6 },
    }],
    dealers: [{
      dealer: 'Dealer A', months: ['2026-10', '2026-11', '2026-12'], units: [558, 497, 121], segments: [{ segment: 'PV', units: [330, 298, 70] }],
      verigence: [349, 497, 102], register: [558, 495, 121], fromRegister: [true, false, true], measured: [true, true, false],
      homeUnits: [2665, 1988, 467], sharePercent: [20.9, 25.0, null],
      changes: [{ from: '2026-10', to: '2026-11', units: [558, 497], dealerPercent: -10.9, homePercent: -25.4, marketPercent: -24.9,
        marketEffect: -27.1, homeShareEffect: -0.7, ownShareEffect: 16.9 }],
      monthToDate: { month: '2026-12', throughDay: 7, units: 121, previousMonth: '2026-11', previousSameDays: 174 },
    }],
    all: null,
  },
  territory: {
    year: '2026', month: '2026-11', months: ['2026-10', '2026-11'], homeMaker: 'Mahindra & Mahindra',
    state: { pv: { market: 86889, home: 12377, sharePercent: 14.2, homeLastYear: 10114, homeYoyPercent: 22.4, marketYoyPercent: 18.6,
      shareLastYearPercent: 13.8, sharePoints: 0.4, monthMarket: 8232, monthHome: 1071 },
    cv: { market: 21185, home: 9185, sharePercent: 43.4, homeLastYear: 7955, homeYoyPercent: 15.5, marketYoyPercent: 14.4,
      shareLastYearPercent: 43.0, sharePoints: 0.4, monthMarket: 2010, monthHome: 917 } },
    districts: [{
      district: 'Cuttack', offices: ['Kataka'],
      pv: { market: 11106, home: 1494, sharePercent: 13.5, homeLastYear: 1546, homeYoyPercent: -3.4, marketYoyPercent: 5.3,
        shareLastYearPercent: 14.7, sharePoints: -1.2, monthMarket: 911, monthHome: 130 },
      cv: { market: 2039, home: 696, sharePercent: 34.1, homeLastYear: 772, homeYoyPercent: -9.8, marketYoyPercent: 2.5,
        shareLastYearPercent: 36.4, sharePoints: -2.3, monthMarket: 168, monthHome: 67 },
    }],
  },
  sources: [{ month: '2026-10', segment: 'PV', title: 'FADA October retail', url: 'https://example.org/fada-october' }],
};

const noCuts = { dealers: [], models: [], categories: [], customerTypes: [], priceBands: [], months: [], districts: [], consultants: [] };
const noSplits = { sources: [], enquiryTypes: [], purchaseTypes: [], financeBy: [], fuels: [] };
const khordha = (bookings: number) => ({ key: 'khordha', label: 'Khordha', bookings, invoiced: bookings, pins: 40, byDealer: { 'Dealer A': bookings },
  sharePercent: 20, invoicedPercent: 100, outlets: [] });
const outreach: OutreachInsight = {
  ...envelope('outreach'),
  basis: { bookings: 2251, invoiced: 1011, cancelled: 77, inVerigence: 1600, inDms: 2251, withPin: 2251, pinOnMap: 2240, withDistrict: 2251, pins: 504,
    districts: 24, firstBooking: '2026-10-01', lastBooking: '2026-11-27', dumpUpTo: '2026-11-28', kycCompared: 971, kycSamePin: 700,
    kycSameDistrict: 803, thinBelow: 10 },
  dealerNames: ['Dealer A'], districts: [], pins: [], ...noSplits,
  map: { boundaries: [], cells: [], localities: {}, outlets: [], offMap: 0 },
  kycMap: { cells: [], localities: {}, offMap: 0, placed: 1480, noFile: 651, noPin: 120, districts: [], pins: [] },
  notes: ['These are the bookings in the dealerships\' own DMS booking dumps.'],
  deliveries: {
    basis: { bookings: 2010, invoiced: 2010, cancelled: 0, inVerigence: 2010, inDms: 564, withPin: 564, pinOnMap: 542, withDistrict: 564, pins: 274,
      districts: 37, firstBooking: '2026-09-26', lastBooking: '2026-12-08', dumpUpTo: '2026-12-08', kycCompared: 1152, kycSamePin: 805,
      kycSameDistrict: 940, thinBelow: 10 },
    dealerNames: ['Dealer A'], districts: [khordha(180)], pins: [], ...noSplits,
    sources: [{ key: 'Broker', label: 'Broker', bookings: 115, sharePercent: 5.7, invoiced: 115, invoicedPercent: 100, cancelled: 0, byDealer: { 'Dealer A': 115 }, thin: false }],
    map: { boundaries: [], cells: [], localities: {}, outlets: [], offMap: 0 },
    kycMap: { cells: [], localities: {}, offMap: 67, placed: 1646, noFile: 0, noPin: 364, districts: [khordha(369)], pins: [] },
    notes: ['These are the deliveries every other report here counts.'],
  },
};

const sold = (taken: number, percent: number, over: Partial<AddonCell> = {}): AddonCell => ({
  taken, percent, notTaken: 1960 - taken, amount: taken * 2000, typical: 2021, expectedPercent: percent, gap: 0, ...over });
const addons: AddonsInsight = {
  ...envelope('addons'), ...noCuts,
  basis: { deliveries: 2010, statementDeals: 1960, withoutStatement: 50, thinBelow: 10, consultantDeals: 8 },
  products: [{ key: 'rsa', label: 'RSA' }, { key: 'fastag', label: 'FASTag' }, { key: 'extendedWarranty', label: 'Extended warranty' }],
  network: { deals: 1960, rsa: sold(537, 27.4), fastag: sold(448, 22.9, { typical: 600 }), extendedWarranty: sold(240, 12.2, { typical: 17999 }) },
  dealers: [{ key: 'a', label: 'Dealer A', parent: null, thin: false, deals: 919, rsa: sold(283, 30.8), fastag: sold(17, 1.8, { gap: -185, expectedPercent: 22 }),
    extendedWarranty: sold(123, 13.4) }],
  outlets: [{ key: 'o', label: 'Dealer A - Town', parent: 'Dealer A', thin: false, deals: 737, rsa: sold(201, 27.3), fastag: sold(13, 1.8, { gap: -150 }),
    extendedWarranty: sold(86, 11.7) }],
  reach: [{ key: 'rsa', bestDealer: 'Dealer A', bestPercent: 30.8, typical: 2021, units: 67, amount: 135_407,
    dealers: [{ dealer: 'Dealer A', percent: 30.8, units: 0, amount: 0 }, { dealer: 'Dealer B', percent: 18.7, units: 33, amount: 66_693 }] },
  { key: 'fastag', bestDealer: 'Dealer C', bestPercent: 48, typical: 600, units: 493, amount: 295_800,
    dealers: [{ dealer: 'Dealer A', percent: 1.8, units: 424, amount: 254_400 }] }],
};

const insured = (over: Partial<InsuranceBlock> = {}): InsuranceBlock => ({
  deals: 1944, inhouse: 1302, inhousePercent: 67, outside: 642, noPolicy: 31, inhousePremium: 62_000_000, typicalInhousePremium: 40555,
  typicalOutsidePremium: 28072, inhouseRate: 3.76, outsideRate: 2.59, lostPremium: 33_087_217, expectedPercent: 67, gapPolicies: 0, ...over,
});
const insurance: DeliveredInsuranceInsight = {
  ...envelope('insurance'), ...noCuts,
  basis: { deliveries: 1993, statementDeals: 1944, withoutStatement: 49, thinBelow: 10, consultantDeals: 8, coversReadInhouse: 1250, coversReadOutside: 407, categoryNotSet: 1 },
  categoryNames: { PV: 'Passenger vehicles', CV: 'Commercial vehicles', EV: 'Electric vehicles' },
  network: insured(),
  categories: [
    { key: 'PV', label: 'PV', parent: null, thin: false, ...insured({ deals: 1105, inhouse: 861, inhousePercent: 77.9, outside: 244, noPolicy: 12, lostPremium: 12_400_000 }) },
    { key: 'CV', label: 'CV', parent: null, thin: false, ...insured({ deals: 668, inhouse: 301, inhousePercent: 45.1, outside: 367, noPolicy: 17, lostPremium: 18_900_000 }) },
    { key: 'EV', label: 'EV', parent: null, thin: false, ...insured({ deals: 170, inhouse: 140, inhousePercent: 82.4, outside: 30, noPolicy: 1, lostPremium: 1_700_000 }) },
    { key: '-', label: 'Category not set', parent: null, thin: true, ...insured({ deals: 1, inhouse: 0, inhousePercent: 0, outside: 1, noPolicy: 1, lostPremium: 40_555 }) },
  ],
  dealerCategories: [
    { key: 'a|PV', label: 'PV', parent: 'Dealer A', dealerId: 'a', category: 'PV', thin: false, ...insured({ deals: 600, inhouse: 480, inhousePercent: 80 }) },
    { key: 'a|CV', label: 'CV', parent: 'Dealer A', dealerId: 'a', category: 'CV', thin: false, ...insured({ deals: 400, inhouse: 160, inhousePercent: 40 }) },
    { key: 'b|EV', label: 'EV', parent: 'Dealer B', dealerId: 'b', category: 'EV', thin: false, ...insured({ deals: 90, inhouse: 72, inhousePercent: 80 }) },
  ],
  outlets: [{ key: 'o', label: 'Dealer A - Commercial', parent: 'Dealer A', thin: false, ...insured({ deals: 98, inhouse: 34, inhousePercent: 34.7, expectedPercent: 56, gapPolicies: -21, outside: 64, lostPremium: 1_900_000 }) }],
  channels: [], insurers: [{ insurer: 'Oriental Insurance', inhouse: 15, outside: 137, premium: 4_000_000 }],
  covers: [{ cover: 'Engine protect', inhousePercent: 47.8, outsidePercent: 32.7 }],
  statementCheck: { compared: 1257, equal: 1111, statementHigher: 102, statementHigherAmount: 412_000, typicalHigher: 3335, statementLower: 44 },
  outsideAgents: [
    { key: 'code:AG101', agent: 'Ramesh Agencies', code: 'AG-101', codes: ['AG-101'], policies: 31, premium: 982_855, dealers: ['Dealer A'],
      byDealer: { 'Dealer A': 31 }, outlets: [{ outlet: 'Dealer A - Commercial', policies: 31 }], insurers: [{ insurer: 'Oriental Insurance', policies: 31 }] },
    { key: 'none', agent: 'No agent or code on the policy', code: null, codes: [], policies: 117, premium: 4_329_656, dealers: ['Dealer A'],
      byDealer: { 'Dealer A': 117 }, outlets: [], insurers: [] },
  ],
};

const fitted = (over: Partial<AccessoriesBlock> = {}): AccessoriesBlock => ({
  deals: 1944, takers: 1455, attachPercent: 74.8, none: 489, amount: 32_600_000, perDelivery: 16770, typicalOfTakers: 12100, percentOfPrice: 0.86,
  expectedPerDelivery: 16770, gap: 0, coveredByDiscount: 720, coveredByDiscountPercent: 49.5, ...over,
});
const accessories: AccessoriesInsight = {
  ...envelope('accessories'), ...noCuts,
  basis: { deliveries: 1993, statementDeals: 1944, withoutStatement: 49, thinBelow: 10, consultantDeals: 8 },
  network: fitted(),
  outlets: [{ key: 'o', label: 'Dealer A - Town', parent: 'Dealer A', thin: false, ...fitted({ deals: 157, perDelivery: 11062, expectedPerDelivery: 17400, gap: -995_000 }) }],
  valueBands: [{ band: 'None', deals: 489 }, { band: '₹5,000–15,000', deals: 591 }],
  discount: { withAccessories: { deals: 1455, perCar: 23814 }, withoutAccessories: { deals: 489, perCar: 15327 }, kitDiscountDeals: 152, kitDiscount: 780_000 },
  invoices: { takers: 1455, withInvoice: 1302, chargedNoInvoice: 153, invoiceNoCharge: 150, compared: 1297, agree: 1087, statementHigher: 101, invoiceHigher: 111 },
  items: { journeysWithInvoice: 1460, lines: 7300, units: 7600, value: 30_000_000, itemsSeen: 825, topModels: ['SUV'],
    items: [{ label: 'RAIN VISOR SET', lines: 329, units: 329, value: 434_656, journeys: 329, dealers: { 'Dealer A': 329 }, models: { SUV: 200 } }] },
  drill: {
    deliveriesWithInvoice: 1465,
    models: [{ key: 'SUV', label: 'SUV', deliveries: 199, itemsSeen: 197, value: 5_048_158, items: [
      { label: 'MUD FLAP SET', deliveries: 143, fitPercent: 71.9, units: 143, value: 140_283, perUnit: 981, split: { 'Dealer A': 79, 'Dealer B': 61.5 } }] }],
    dealers: [{ key: 'Dealer B', label: 'Dealer B', deliveries: 72, itemsSeen: 254, value: 900_000, items: [
      { label: 'WELCOME KIT', deliveries: 27, fitPercent: 37.5, units: 27, value: 54_000, perUnit: 2000, split: { SUV: 40 } }] }],
  },
};

const buyer = (over: Partial<BuyerProfile> = {}): BuyerProfile => ({
  deliveries: 1392, sharePercent: 100, typicalAge: 37, passengerPercent: 62, commercialPercent: 34, electricPercent: 7, typicalExShowroom: 1_085_000,
  statementDeals: 1350, financedPercent: 90.5, inhouseInsurancePercent: 69.9, accessoriesPerDelivery: 17188, extendedWarrantyPercent: 12.5,
  discountPerCar: 21500, topModels: [{ model: 'Pick-up', deliveries: 463 }], ...over,
});
const bands = { '18–25': 16, '26–35': 93, '36–45': 77, '46–55': 30, '56 and above': 34 };
const buyers: BuyersInsight = {
  ...envelope('buyers'),
  basis: { deliveries: 1993, individuals: 1438, notIndividuals: 555, withAge: 1392, withoutAge: 46, withGender: 1300, thinBelow: 10 },
  ageGroups: Object.keys(bands), network: buyer(),
  groups: Object.entries(bands).map(([group, deliveries]) => ({ group, ...buyer({ deliveries, sharePercent: Math.round((deliveries / 250) * 100), accessoriesPerDelivery: group === '56 and above' ? 27341 : 15000 }) })),
  models: [{ key: 'SUV', label: 'SUV', parent: 'PV', thin: false, deliveries: 250, typicalAge: 38, bands, under36Percent: 43.6, over45Percent: 25.6, femalePercent: 21 }],
  categories: [], dealers: [{ key: 'a', label: 'Dealer A', parent: null, thin: false, deliveries: 250, typicalAge: 38, bands, under36Percent: 43.6, over45Percent: 25.6, femalePercent: 21 }],
  outlets: [],
  genders: [{ gender: 'Men', ...buyer({ deliveries: 1040 }) }, { gender: 'Women', ...buyer({ deliveries: 260, typicalAge: 35 }) }],
};

describe('the Dealer principal reports render what the server sent', () => {
  it('every report has a tab, and an unknown one opens Deliveries', () => {
    expect(PRINCIPAL_REPORTS.every((key) => PRINCIPAL_REPORT_INFO[key].label)).toBe(true);
    expect(principalReportFromParam('stock')).toBe('stock');
    expect(principalReportFromParam('sales')).toBe('deliveries');
    expect(principalReportFromParam(null)).toBe('deliveries');
  });

  it('deliveries: the count by the VIN rule, and the bookings still open', () => {
    const text = words(render(<DeliveriesReport data={deliveries} />));
    expect(text).toContain('1,563');
    expect(text).toContain('Vehicle VIN / chassis on file');
    expect(text).toContain('Bookings still open');
    expect(text).toContain('1,256');
    expect(text).toContain('Delivery date from the gate pass on 1,189 deliveries, the DMS delivery dump on 120, the recorded date on 1 and the day the delivery was started on 373.');
  });

  it('products: of deliveries with the statement, and what is charged per delivery', () => {
    const text = words(render(<ProductsReport data={products} />));
    expect(text).toContain('In-house insurance');
    expect(text).toContain('67%');
    expect(text).toContain('₹57,374');
    expect(text).toContain('32 deliveries have no statement yet');
    expect(text).not.toMatch(/\bPC\b|confirmed by/);    // one uniform answer: never who or what decided it
  });

  it('discount: Outscope set against Inscope', () => {
    const text = words(render(<ScopeDiscountReport data={discount} />));
    expect(text).toContain('₹21,137');
    expect(text).toContain('₹32,076');
    expect(text).toContain('₹10,939');
    expect(text).toContain('Average discount per car, by model');
    expect(text).toContain('Few');   // four Outscope deliveries of a model are marked
  });

  it('sales consultants: listed with their index and what they sell', () => {
    const text = words(render(<ConsultantsReport data={consultants} />));
    expect(text).toContain('Asha Rout');
    expect(text).toContain('1.42');
    expect(text).toContain('348 more names have fewer than 5 deliveries each');
    expect(text).toContain('Who delivers the most');
    expect(text).toContain('Scorecard');
    expect(text).toContain('₹58,300');                  // charged with the car per delivery, in the table
  });

  it('stock age: who sells older stock, and the oldest vehicles', () => {
    const text = words(render(<StockReport data={stock} />));
    expect(text).toContain('90 days and older');
    expect(text).toContain('137');
    expect(text).toContain('₹36,939');
    expect(text).toContain('DLA-TW-261101-004');
    expect(text).toContain('507 days');
  });

  it('insurance: what goes outside, what it costs, and the outlet against its model mix', () => {
    const text = words(render(<InsuranceReport data={insurance} />));
    expect(text).toContain('Premium not written in-house');
    expect(text).toContain('₹3.31 crore');
    expect(text).toContain('3.76% / 2.59%');
    expect(text).toContain('outside is 31% cheaper');
    expect(text).toContain('−21');                      // the outlet's gap, in policies
    expect(text).toContain('on 102 it is higher');
    expect(text).not.toMatch(/\bPC\b|confirmed by/);
  });

  it('insurance: broken up by PV, CV and EV', () => {
    const text = words(render(<InsuranceReport data={insurance} />));
    expect(text).toContain('Insurance by vehicle category: PV, CV and EV');
    expect(text).toContain('In-house share by dealership and category');
    expect(text).toContain('PV, CV and EV: in-house against outside');
    for (const name of ['Passenger vehicles', 'Commercial vehicles', 'Electric vehicles']) expect(text).toContain(name);
    expect(text).toContain('78% · 861');
    expect(text).toContain('45% · 301');
    expect(text).toContain('1 delivery has no model identified yet');
    // A report read before the category rows were added still opens.
    const { categories: _c, dealerCategories: _d, categoryNames: _n, ...before } = insurance;
    expect(words(render(<InsuranceReport data={{ ...before, categories: [] }} />))).toContain('Premium not written in-house');
  });

  it('insurance: the outside agents are listed with whose deliveries they were on', () => {
    const text = words(render(<InsuranceReport data={insurance} />));
    expect(text).toContain('Outside agents: who took the policies');
    expect(text).toContain('Ramesh Agencies');
    expect(text).toContain('Code AG-101');
    expect(text).toContain('No agent or code on the policy');
    expect(text).not.toMatch(/\bPC\b|confirmed by/);
  });

  it('accessories: the drill-down lists what one model was fitted with, dealership by dealership', () => {
    const text = words(render(<AccessoriesReport data={accessories} />));
    expect(text).toContain('Drill down: what goes on each model, and at each dealership');
    expect(text).toContain('SUV: 199 deliveries with an accessory invoice on file');
    expect(text).toContain('MUD FLAP SET');
    expect(text).toContain('72% · 143');
    expect(text).toContain('62%');                                 // the same item at Dealer B
  });

  it('accessories: rupees per delivery against the same models, and the invoice check', () => {
    const text = words(render(<AccessoriesReport data={accessories} />));
    expect(text).toContain('₹16,770');
    expect(text).toContain('Covered by discount');
    expect(text).toContain('−₹9.95 lakh');               // the outlet below what its models bring
    expect(text).toContain('153 statements charge accessories with no accessory invoice on file');
    expect(text).toContain('RAIN VISOR SET');
  });

  it('buyers: age groups by model and what each takes', () => {
    const text = words(render(<BuyersReport data={buyers} />));
    expect(text).toContain('Age groups by model');
    expect(text).toContain('37 yrs');
    expect(text).toContain('56 and above');
    expect(text).toContain('₹27,341');
    expect(text).toContain('555 Corporate / Company');
  });

  it('customer outreach: it opens on the deliveries every report counts, placed by the KYC PIN or the DMS PIN', () => {
    const text = words(render(<OutreachReport data={outreach} />));
    expect(text).toContain('Deliveries');
    expect(text).toContain('Bookings (DMS)');
    expect(text).toContain('The same 2,010 deliveries the other reports count');
    expect(text).toContain('Place customers by');
    expect(text).toContain('1,646 placed');                        // by the KYC PIN
    expect(text).toContain('364 have no KYC PIN read');
    expect(text).toContain('With their DMS booking');
    expect(text).toContain('These are the deliveries every other report here counts.');
    expect(text).not.toContain('Share invoiced');                  // a delivery has no DMS stage to show
  });

  it('customer outreach: an older server without the deliveries view shows the DMS bookings', () => {
    const text = words(render(<OutreachReport data={{ ...outreach, deliveries: undefined as never }} />));
    expect(text).toContain('Bookings in the DMS');
    expect(text).toContain('1,011 are at the DMS\'s Invoiced stage, which is not the count of deliveries');
    expect(text).not.toContain('Bookings (DMS)');                  // no switch without the second view
  });

  it('RSA, FASTag and warranty: each product on its own, and what matching the best dealership would bill', () => {
    const text = words(render(<AddonsReport data={addons} />));
    expect(text).toContain('27.4%');                               // RSA across the network
    expect(text).toContain('448 of 1,960 deliveries');             // FASTag
    expect(text).toContain("493 more deliveries at Dealer C's 48.0%");
    expect(text).toContain('1.8% · 13');                           // a low rate is not rounded away
    expect(text).toContain('RSA: what matching Dealer A would bill');
    expect(text).toContain('RSA by outlet, against its model mix');
  });

  it('market: the published month beside the dealerships, the current month marked to date', () => {
    const text = words(render(<MarketReport data={market} />));
    expect(text).toContain('64,982');
    expect(text).toContain('(to date)');
    expect(text).toContain('FADA October retail');
    expect(text).toContain('6.03');
    expect(text).toContain('Each dealership against Mahindra & Mahindra in Odisha');
    expect(text).toContain('1,515');
    expect(text).toContain('25.9%');
    expect(text).toContain('179 · 11.8%');
  });

  it('market: growth on last year, the dealership inside the maker, and the districts', () => {
    const text = words(render(<MarketReport data={market} />));
    expect(text).toContain('Odisha car market, Oct to Nov 2026');
    expect(text).toContain('+18.6%');                              // the state market, year to date
    expect(text).toContain('share 14.2%, +0.4 pt on last year');   // the maker inside it
    expect(text).toContain('who gained share and who lost it');
    expect(text).toContain('DMS delivery register');               // the fuller record is explained
    expect(text).toContain('558 to 497');
    expect(text).toContain('+16.9 pt');                            // from its own share of the maker
    expect(text).toContain('Dealer A 121 on Dec 1 to 7, against 174 on the same days of Nov 2026');
    expect(text).toContain('District by district');
    expect(text).toContain('Kataka');                              // the office the district's figure is of
    expect(text).toContain('−1.2 pt');
    expect(text).toContain('often the office beside the dealership');
  });

  it('market: without the state file the growth and district sections are left out', () => {
    const text = words(render(<MarketReport data={{ ...market, growth: null, territory: null }} />));
    expect(text).not.toContain('District by district');
    expect(text).not.toContain('who gained share');
    expect(text).toContain('Mahindra & Mahindra PV retail, all India');
  });
});
