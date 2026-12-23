import { barOption, TONE } from './charts/chartOptions';

/* Insurance by vehicle category (product owner 2026-12-23: "for insurance need to show break up
   EV, CV, PV wise"). The category is the price masters' for the vehicle's model; the rows arrive
   in the one order every report lists them: PV, CV, EV, then the deals no category is set for. */

/** One colour per category, apart from the in-house / outside colours it is drawn beside. */
export const CATEGORY_COLOR: Record<string, string> = { PV: '#6929c4', CV: '#009d9a', EV: '#198038' };
const CATEGORY_ORDER = ['PV', 'CV', 'EV'];

/** "PV · Passenger vehicles"; a row with no category keeps its own label. */
export function categoryName(row: { key: string; label: string }, names?: Record<string, string>): string {
  const name = names?.[row.key];
  return name ? `${row.label} · ${name}` : row.label;
}

const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

export interface CategorySplit { label: string; deals: number; inhouse: number; outside: number; noPolicy: number }

/** Each category's deals as shares: in-house, outside, no policy on file. */
export function categorySplitOption(rows: CategorySplit[]) {
  if (!rows.some((row) => row.deals > 0)) return null;
  return barOption({
    horizontal: true, percent: true, labelWidth: 220,
    categories: rows.map((row) => `${row.label} (${new Intl.NumberFormat('en-IN').format(row.deals)})`),
    series: [
      { name: 'In-house', data: rows.map((row) => share(row.inhouse, row.deals)), color: TONE.primary },
      { name: 'Outside', data: rows.map((row) => share(row.outside, row.deals)), color: TONE.warning },
      { name: 'No policy on file', data: rows.map((row) => share(row.noPolicy, row.deals)), color: TONE.quiet },
    ],
  });
}

export interface DealerCategoryCell { parent: string | null; category: string; deals: number; inhousePercent: number | null }

/** The in-house share of each dealership's PV, CV and EV, side by side. */
export function dealerCategoryOption(rows: DealerCategoryCell[]) {
  const cells = rows.filter((row) => CATEGORY_ORDER.includes(row.category) && row.deals > 0);
  const dealers = [...new Set(cells.map((row) => row.parent ?? 'Dealership not set'))].sort();
  if (!dealers.length) return null;
  const present = CATEGORY_ORDER.filter((category) => cells.some((row) => row.category === category));
  return barOption({
    format: (value) => `${value}%`, max: 100, categories: dealers,
    series: present.map((category) => ({
      name: category, color: CATEGORY_COLOR[category],
      data: dealers.map((dealer) => cells.find((row) => (row.parent ?? 'Dealership not set') === dealer && row.category === category)?.inhousePercent ?? null),
    })),
  });
}
