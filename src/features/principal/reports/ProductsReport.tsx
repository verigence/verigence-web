import { useState } from 'react';

import { barOption, SERIES, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, percent, rupees, rupeesShort, shortOutlet } from '../../insights/insightFormat';
import {
  CellBar, DataTable, GROUPING_NAME, GroupName, Section, Switcher, Tiles, type Column,
} from '../../insights/InsightParts';
import type { DeliveredProductRow, ProductsInsight } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'dealers', label: 'Dealership' },
  { value: 'outlets', label: 'Outlet' },
  { value: 'models', label: 'Model' },
  { value: 'scopes', label: 'Deal type' },
] as const;
type Group = (typeof GROUPS)[number]['value'];
const NAME: Record<string, string> = { ...GROUPING_NAME, scopes: 'Deal type' };

/** Products sold with the car, on deliveries that have the account statement on file. */
export default function ProductsReport({ data }: { data: ProductsInsight }) {
  const [group, setGroup] = useState<Group>('dealers');
  const rows = data[group];
  const network = data.network;
  const outlets = topBy(data.outlets, (row) => row.deals, 16);
  const mostCharged = Math.max(...rows.map((row) => row.perDelivery ?? 0), 1);

  const columns: Column<DeliveredProductRow>[] = [
    { key: 'label', label: NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' ? row : { ...row, parent: null }} thinBelow={data.basis.thinBelow} /> },
    { key: 'deals', label: 'Deliveries', numeric: true, value: (row) => row.deals, render: (row) => count(row.deals) },
    ...data.products.map((product): Column<DeliveredProductRow> => ({
      key: product.key, label: product.label, numeric: true, value: (row) => row.products[product.key]?.percent,
      render: (row) => <CellBar value={row.products[product.key]?.percent} max={100}
                                display={`${percent(row.products[product.key]?.percent)} · ${count(row.products[product.key]?.count)}`} />,
    })),
    { key: 'perDelivery', label: 'Charged per delivery', numeric: true, value: (row) => row.perDelivery,
      render: (row) => <CellBar value={row.perDelivery} max={mostCharged} display={rupees(row.perDelivery)} tone="b" /> },
  ];

  return (
    <>
      <Tiles label="Share of deliveries that took each product" items={[
        ...data.products.map((product) => ({
          label: product.label, value: percent(network.products[product.key]?.percent),
          detail: `${count(network.products[product.key]?.count)} of ${count(network.deals)}`
            + (network.products[product.key]?.typical ? ` · typical ${rupeesShort(network.products[product.key]?.typical)}` : ''),
          meter: network.products[product.key]?.percent ?? null,
        })),
        { label: 'Charged per delivery', value: rupees(network.perDelivery), detail: 'Insurance, accessories, FASTag, RSA, EW' },
      ]} />

      <div className="ins-grid">
        <Section title="Each dealership against the others" description="Share of the dealership's deliveries that took each product.">
          <Chart label="Product penetration by dealership" height={340} empty="No delivery with a statement in this period."
                 option={data.dealers.length ? barOption({
                   categories: data.products.map((product) => product.label), format: (value) => `${value}%`, max: 100,
                   series: data.dealers.map((dealer, index) => ({
                     name: dealer.label, color: SERIES[index % SERIES.length],
                     data: data.products.map((product) => dealer.products[product.key]?.percent ?? null) })),
                 }) : null} />
        </Section>
        <Section title="Charged with the car, per delivery" description="Insurance premium, accessories, FASTag, RSA and extended warranty over all the outlet's deliveries.">
          <Chart label="Rupees charged per delivery by outlet" height={barsHeight(outlets.length)}
                 option={outlets.length ? barOption({
                   horizontal: true, labels: true, format: rupeesShort, categories: outlets.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [{ name: 'Charged per delivery', data: outlets.map((row) => row.perDelivery), color: TONE.primary }],
                   reference: network.perDelivery ? { value: network.perDelivery, label: 'All' } : undefined,
                 }) : null} />
        </Section>
      </div>

      <Section title="Insurance: in-house against outside" description="How the insurance on these deliveries was placed, by the one insurance rule.">
        <Chart label="Deliveries by insurance channel" height={barsHeight(data.insuranceChannels.length, true)} empty="No delivery with a statement in this period."
               option={data.insuranceChannels.length ? barOption({
                 horizontal: true, stacked: true, labelWidth: 280, categories: data.insuranceChannels.map((row) => row.label),
                 series: [
                   { name: 'In-house', data: data.insuranceChannels.map((row) => (row.inhouse ? row.deals : 0)), color: TONE.good },
                   { name: 'Outside or none', data: data.insuranceChannels.map((row) => (row.inhouse ? 0 : row.deals)), color: TONE.warning },
                 ],
               }) : null} />
      </Section>

      <Section title={`By ${NAME[group].toLowerCase()}`}
               description="Share of the group's deliveries that took the product, and the count beside it."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'deals', direction: 'desc' }}
                   csvName={`products-on-deliveries-by-${group}`} caption={`Products sold by ${NAME[group].toLowerCase()}`}
                   empty="No delivery with a statement matches these filters." rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <p className="ins-footnote">
        Of {count(data.basis.statementDeals)} deliveries with the account statement (NDC) on file.
        {data.basis.withoutStatement > 0 ? ` ${count(data.basis.withoutStatement)} deliveries have no statement yet and are not counted.` : ''}
      </p>
    </>
  );
}
