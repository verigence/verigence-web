import { useState } from 'react';

import { barOption, SERIES, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, monthLabel, percent as wholePercent, rupees, rupeesShort, shortOutlet, signed } from '../../insights/insightFormat';

/** These products sell on a few deliveries in a hundred: one decimal keeps 1.8% from reading as 2%. */
const percent = (value: number | null | undefined) => wholePercent(value, 1);
import { CellBar, DataTable, GroupName, Section, Switcher, Tiles, type Column } from '../../insights/InsightParts';
import type { AddonKey, AddonRow, AddonsInsight } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'outlets', label: 'Outlet' },
  { value: 'dealers', label: 'Dealership' },
  { value: 'models', label: 'Model' },
  { value: 'customerTypes', label: 'Customer type' },
  { value: 'priceBands', label: 'Price band' },
  { value: 'consultants', label: 'Consultant' },
] as const;
type Group = (typeof GROUPS)[number]['value'];
const NAME: Record<Group, string> = {
  outlets: 'Outlet', dealers: 'Dealership', models: 'Model', customerTypes: 'Customer type', priceBands: 'Price band', consultants: 'Sales consultant',
};

/** RSA, FASTag and extended warranty on deliveries: each on its own, against the model mix and the best dealership. */
export default function AddonsReport({ data }: { data: AddonsInsight }) {
  const [group, setGroup] = useState<Group>('outlets');
  const [product, setProduct] = useState<AddonKey>(data.products[0]?.key ?? 'rsa');
  const network = data.network;
  const label = (key: AddonKey) => data.products.find((entry) => entry.key === key)?.label ?? key;
  const name = label(product);
  const rows = data[group];
  const outlets = topBy(data.outlets, (row) => row.deals, 18);
  const models = topBy(data.models, (row) => row.deals, 16);
  const months = data.months.filter((row) => row.key !== '-');
  const reach = data.reach.find((entry) => entry.key === product);

  const columns: Column<AddonRow>[] = [
    { key: 'label', label: NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' || group === 'consultants' ? row : { ...row, parent: null }} thinBelow={data.basis.thinBelow} /> },
    { key: 'deals', label: 'Deliveries', numeric: true, value: (row) => row.deals, render: (row) => count(row.deals) },
    ...data.products.flatMap((entry): Column<AddonRow>[] => [
      { key: `${entry.key}-percent`, label: entry.label, numeric: true, value: (row) => row[entry.key].percent,
        render: (row) => <CellBar value={row[entry.key].percent} max={100} display={`${percent(row[entry.key].percent)} · ${count(row[entry.key].taken)}`} /> },
      { key: `${entry.key}-gap`, label: `${entry.label}: gap`, numeric: true, value: (row) => row[entry.key].gap,
        render: (row) => <span className={row[entry.key].gap <= -5 ? 'ins-tag ins-tag--flush is-warning' : undefined}>{signed(row[entry.key].gap, 0)}</span> },
    ]),
    { key: 'amount', label: `${name} billed`, numeric: true, value: (row) => row[product].amount, render: (row) => rupeesShort(row[product].amount) },
    { key: 'typical', label: `${name}: typical charge`, numeric: true, value: (row) => row[product].typical, render: (row) => rupees(row[product].typical) },
  ];

  return (
    <>
      <Tiles label="Share of deliveries that took each product" items={data.products.flatMap((entry) => {
        const cell = network[entry.key];
        const best = data.reach.find((row) => row.key === entry.key);
        return [
          { label: entry.label, value: percent(cell.percent), detail: `${count(cell.taken)} of ${count(network.deals)} deliveries · ${count(cell.notTaken)} without`, meter: cell.percent },
          { label: `${entry.label}: at the best dealership's rate`, value: best ? `+${rupeesShort(best.amount)}` : '—',
            detail: best ? `${count(best.units)} more deliveries at ${best.bestDealer}'s ${percent(best.bestPercent)} · typical charge ${rupees(best.typical)}` : 'Not enough deliveries to say' },
        ];
      })} />

      <div className="ins-grid">
        <Section title="Each dealership against the others" description="Share of the dealership's deliveries the statement charges the product on.">
          <Chart label="RSA, FASTag and extended warranty by dealership" height={320} empty="No delivery with a statement in this period."
                 option={data.dealers.length ? barOption({
                   categories: data.products.map((entry) => entry.label), format: (value) => `${value}%`, max: 100,
                   series: data.dealers.map((dealer, index) => ({
                     name: dealer.label, color: SERIES[index % SERIES.length], data: data.products.map((entry) => dealer[entry.key].percent) })),
                 }) : null} />
        </Section>
        <Section title="By delivery month" description="Share of the month's deliveries that took each product.">
          <Chart label="RSA, FASTag and extended warranty by delivery month" height={320} empty="No delivery with a statement in this period."
                 option={months.length ? barOption({
                   categories: months.map((row) => `${monthLabel(row.key)} (${count(row.deals)})`), format: (value) => `${value}%`, max: 100,
                   series: data.products.map((entry, index) => ({ name: entry.label, color: SERIES[index % SERIES.length], data: months.map((row) => row[entry.key].percent) })),
                 }) : null} />
        </Section>
      </div>

      <section className="ins-toolbar" aria-label="Which product the charts below show">
        <div className="ins-field ins-pinsource">
          <label>Product</label>
          <Switcher label="Product" options={data.products.map((entry) => ({ value: entry.key, label: entry.label }))} value={product} onChange={setProduct} />
        </div>
        <p className="ins-footnote ins-pinsource__note">
          {`${name}: on ${count(network[product].taken)} of ${count(network.deals)} deliveries, ${rupeesShort(network[product].amount)} billed, typical charge ${rupees(network[product].typical)}.`}
          {reach ? ` ${reach.bestDealer} sells it most often (${percent(reach.bestPercent)}).` : ''}
        </p>
      </section>

      <div className="ins-grid">
        <Section title={`${name} by outlet, against its model mix`} description="Expected is what the outlet would sell at the network's rate for each model it delivers.">
          <Chart label={`${name} share by outlet, actual and expected`} height={barsHeight(outlets.length * 1.6, true)} empty="No delivery with a statement in this period."
                 option={outlets.length ? barOption({
                   horizontal: true, format: (value) => `${value}%`, max: 100, categories: outlets.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [
                     { name: 'Sold on', data: outlets.map((row) => row[product].percent), color: TONE.primary },
                     { name: 'Expected for its models', data: outlets.map((row) => row[product].expectedPercent), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
        <Section title={`${name} by model`} description="Share of the model's deliveries that took it, the busiest models first.">
          <Chart label={`${name} share by model`} height={barsHeight(models.length)} empty="No delivery with a statement in this period."
                 option={models.length ? barOption({
                   horizontal: true, labels: true, format: (value) => `${value}%`, max: 100, categories: models.map((row) => `${row.label} (${count(row.deals)})`),
                   series: [{ name: name, data: models.map((row) => row[product].percent), color: TONE.primary }],
                   reference: network[product].percent != null ? { value: network[product].percent, label: 'All' } : undefined,
                 }) : null} />
        </Section>
      </div>

      {reach ? (
        <Section title={`${name}: what matching ${reach.bestDealer} would bill`}
                 description={`The extra deliveries each dealership would sell ${name} on at ${reach.bestDealer}'s ${percent(reach.bestPercent)}, priced at the typical charge of ${rupees(reach.typical)}. It is what would be billed, not the margin on it.`}>
          <DataTable
            columns={[
              { key: 'dealer', label: 'Dealership', value: (row) => row.dealer },
              { key: 'percent', label: 'Sells it on', numeric: true, value: (row) => row.percent, render: (row) => percent(row.percent) },
              { key: 'units', label: 'More deliveries at the best rate', numeric: true, value: (row) => row.units, render: (row) => count(row.units) },
              { key: 'amount', label: 'Would bill', numeric: true, value: (row) => row.amount, render: (row) => rupeesShort(row.amount) },
            ]}
            rows={reach.dealers} rowKey={(row) => row.dealer} sort={{ key: 'amount', direction: 'desc' }} csvName={`${product}-at-the-best-dealership-rate`}
            caption={`${name} at the best dealership's rate`} empty="Not enough deliveries to say." />
        </Section>
      ) : null}

      <Section title={`By ${NAME[group].toLowerCase()}`}
               description="Share of the group's deliveries that took each product and the count beside it. Gap is deliveries above (+) or below (−) what the group's own model mix takes across the network."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'deals', direction: 'desc' }} pageSize={group === 'dealers' ? undefined : 25}
                   csvName={`rsa-fastag-warranty-by-${group}`} caption={`RSA, FASTag and extended warranty by ${NAME[group].toLowerCase()}`}
                   empty={group === 'consultants' ? `No consultant has ${data.basis.consultantDeals} deliveries with a statement in this period.` : 'No delivery with a statement matches these filters.'}
                   rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <p className="ins-footnote">
        Of {count(data.basis.statementDeals)} deliveries with the account statement (NDC) on file.
        {data.basis.withoutStatement > 0 ? ` ${count(data.basis.withoutStatement)} deliveries have no statement yet and are not counted.` : ''}
      </p>
    </>
  );
}
