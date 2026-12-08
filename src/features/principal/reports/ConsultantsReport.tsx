import { barOption, scatterOption, scorecardOption, SERIES, standings, type ScoreCell } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, percent, rupees, rupeesShort, shortOutlet } from '../../insights/insightFormat';
import { DataTable, Section, Tiles, type Column } from '../../insights/InsightParts';
import type { ConsultantRow, ConsultantsInsight } from '../../../services/audit-core/uc03PrincipalInsights';

/** The products a consultant's table carries (the loan and the certificate are not theirs to sell). */
const SOLD = ['insurance', 'accessories', 'extendedWarranty', 'rsa', 'fastag', 'finance'];

/** How many consultants the leaderboard and the scorecard draw (the table lists them all). */
const DRAWN = 20;

interface Measure {
  label: string;
  value: (row: ConsultantRow) => number | null | undefined;
  text: (value: number) => string;
  /** A low figure is the strong one (discount given). */
  lowerIsBetter?: boolean;
}

/** Sales consultants: who delivers, at what discount, and what they sell with the car. */
export default function ConsultantsReport({ data }: { data: ConsultantsInsight }) {
  const basis = data.basis;
  const rows = data.consultants;
  const measured = rows.filter((row) => row.index != null && row.billedDeliveries > 0);
  const products = data.products.filter((product) => SOLD.includes(product.key));
  const highest = [...measured].sort((a, b) => (b.index ?? 0) - (a.index ?? 0))[0];

  // The leaderboard and the scorecard: the consultants with the most deliveries, in that order.
  const leaders = [...rows].sort((a, b) => b.deliveries - a.deliveries || a.consultant.localeCompare(b.consultant)).slice(0, DRAWN);
  const dealerships = [...new Set(rows.map((row) => row.dealer))].sort();
  const withStatement = (row: ConsultantRow, value: number | null | undefined) => (row.statementDeals ? value : null);
  const measures: Measure[] = [
    { label: 'Deliveries', value: (row) => row.deliveries, text: count },
    { label: 'Discount index', value: (row) => row.index, text: (value) => value.toFixed(2), lowerIsBetter: true },
    { label: 'Charged with the car / delivery', value: (row) => withStatement(row, row.chargedPerDelivery), text: rupeesShort },
    { label: 'In-house insurance', value: (row) => withStatement(row, row.products.insurance), text: (value) => percent(value) },
    { label: 'Accessories / delivery', value: (row) => withStatement(row, row.accessoriesPerDelivery), text: rupeesShort },
    { label: 'Extended warranty', value: (row) => withStatement(row, row.products.extendedWarranty), text: (value) => percent(value) },
    { label: 'RSA', value: (row) => withStatement(row, row.products.rsa), text: (value) => percent(value) },
    { label: 'FASTag', value: (row) => withStatement(row, row.products.fastag), text: (value) => percent(value) },
  ];
  // A consultant's standing is among every consultant listed, not only the ones drawn.
  const standing = measures.map((measure) => standings(rows.map((row) => measure.value(row)), measure.lowerIsBetter));
  const cells: ScoreCell[][] = leaders.map((row) => {
    const at = rows.indexOf(row);
    return measures.map((measure, index) => {
      const value = measure.value(row);
      return { standing: value == null ? null : standing[index][at], text: value == null ? '—' : measure.text(value) };
    });
  });

  const columns: Column<ConsultantRow>[] = [
    { key: 'consultant', label: 'Sales consultant', value: (row) => row.consultant,
      render: (row) => (<><span className="ins-primary">{row.consultant}</span><span className="ins-secondary">{shortOutlet(row.outlet, row.dealer)} · {row.dealer}</span></>) },
    { key: 'deliveries', label: 'Deliveries', numeric: true, value: (row) => row.deliveries, render: (row) => count(row.deliveries) },
    { key: 'topModel', label: 'Sells most', value: (row) => row.topModel },
    { key: 'perCar', label: 'Discount / car', numeric: true, value: (row) => row.perCar, render: (row) => rupees(row.perCar) },
    { key: 'givenPercent', label: '% of ex-showroom', numeric: true, value: (row) => row.givenPercent, render: (row) => percent(row.givenPercent, 2) },
    { key: 'index', label: 'Index', numeric: true, value: (row) => row.index,
      render: (row) => (row.index == null ? '—' : <span className={row.index >= 1.25 ? 'ins-tag ins-tag--flush is-warning' : undefined}>{row.index.toFixed(2)}</span>) },
    { key: 'excess', label: 'Excess discount', numeric: true, value: (row) => row.excess,
      render: (row) => (row.excessDeals ? `${rupees(row.excess)} · ${count(row.excessDeals)}` : '—') },
    { key: 'outscope', label: 'Outscope', numeric: true, value: (row) => row.outscope, render: (row) => count(row.outscope) },
    { key: 'chargedPerDelivery', label: 'Charged with the car / delivery', numeric: true, value: (row) => row.chargedPerDelivery,
      render: (row) => (row.statementDeals ? rupees(row.chargedPerDelivery) : '—') },
    { key: 'accessoriesPerDelivery', label: 'Accessories / delivery', numeric: true, value: (row) => row.accessoriesPerDelivery,
      render: (row) => (row.statementDeals ? rupees(row.accessoriesPerDelivery) : '—') },
    ...products.map((product): Column<ConsultantRow> => ({
      key: product.key, label: product.label, numeric: true, value: (row) => row.products[product.key],
      render: (row) => (row.statementDeals ? percent(row.products[product.key]) : '—'),
    })),
  ];

  return (
    <>
      <Tiles label="Coverage" items={[
        { label: 'Deliveries with a consultant', value: count(basis.named),
          detail: `${percent(basis.deliveries ? (basis.named / basis.deliveries) * 100 : null)} of ${count(basis.deliveries)} deliveries`,
          meter: basis.deliveries ? (basis.named / basis.deliveries) * 100 : null },
        { label: 'Named by the DMS', value: count(basis.fromDms + basis.formAsDms), detail: `${count(basis.fromForm)} more read off the booking form only` },
        { label: 'Consultants listed', value: count(basis.consultantsListed), detail: `${basis.listedFrom} deliveries or more in the period` },
        { label: 'Network discount per car', value: rupees(data.network.perCar), detail: `${percent(data.network.givenPercent, 2)} of ex-showroom` },
        { label: 'Highest index', value: highest?.index != null ? highest.index.toFixed(2) : '—',
          detail: highest ? `${highest.consultant} · ${count(highest.deliveries)} deliveries` : 'No consultant measured', tone: (highest?.index ?? 0) >= 1.25 ? 'warning' : 'default' },
        { label: 'Network excess discount', value: rupeesShort(data.network.excess), detail: `${count(data.network.excessDeals)} deliveries over entitlement` },
      ]} />

      <Section title="Who delivers the most" description={`The ${Math.min(DRAWN, rows.length)} sales consultants with the most deliveries in the period, coloured by dealership.`}>
        <Chart label="Sales consultants by deliveries" height={barsHeight(leaders.length, true)} empty="No consultant has five deliveries in this period."
               option={leaders.length ? barOption({
                 horizontal: true, stacked: true, labelWidth: 200, categories: leaders.map((row) => row.consultant),
                 series: dealerships.map((dealer, index) => ({
                   name: dealer, color: SERIES[index % SERIES.length], data: leaders.map((row) => (row.dealer === dealer ? row.deliveries : null)) })),
               }) : null} />
      </Section>

      <Section title="Scorecard"
               description="The same consultants, measure by measure. Each cell prints the figure and is shaded by where it stands among all the consultants listed: blue is among the strongest, orange among the weakest. For the discount index a low figure is the strong one. Charged with the car is the premium, accessories, FASTag, RSA and warranty billed per delivery.">
        <Chart label="Sales consultant scorecard" height={Math.max(260, leaders.length * 32 + 120)} empty="No consultant has five deliveries in this period."
               option={leaders.length ? scorecardOption({
                 columns: measures.map((measure) => measure.label), rows: leaders.map((row) => row.consultant), cells,
                 detail: leaders.map((row) => `${shortOutlet(row.outlet, row.dealer)} · ${row.dealer}`),
               }) : null} />
      </Section>

      <Section title="Volume against discount" description="Each bubble is a consultant: further right delivers more, higher gives more discount than the same models get elsewhere. The size is the rupees given.">
        <Chart label="Sales consultants by deliveries and discount index" height={440} empty="No consultant has enough deliveries with a deal sheet in this period."
               option={measured.length ? scatterOption({
                 points: [...measured].sort((a, b) => a.dealer.localeCompare(b.dealer)).map((row) => ({
                   name: row.consultant, group: row.dealer, x: row.deliveries, y: row.index ?? 0, size: Math.max(row.given ?? 0, 1),
                   detail: `Excess: ${row.excessDeals ? `${rupees(row.excess)} on ${count(row.excessDeals)}` : 'none'}` })),
                 xLabel: 'Deliveries', yLabel: 'Discount index (1.00 = network)', sizeLabel: 'Discount given',
                 formatX: (value) => count(value), formatY: (value) => value.toFixed(2), formatSize: rupeesShort,
                 reference: { value: 1, label: 'Network' },
               }) : null} />
      </Section>

      <Section title="Sales consultants" description="Product columns are the share of the consultant's deliveries (with a statement) that took the product.">
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'deliveries', direction: 'desc' }} pageSize={25}
                   csvName="sales-consultants" caption="Sales consultants" empty="No consultant has five deliveries in this period." />
      </Section>

      <p className="ins-footnote">
        {count(basis.consultantsWithFew)} more names have fewer than {basis.listedFrom} deliveries each ({count(basis.deliveriesWithFew)} deliveries) and are not listed;
        a name read off a handwritten form in more than one spelling is among them. {count(basis.notNamed)} deliveries carry no consultant at all.
      </p>
    </>
  );
}
