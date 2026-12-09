import { useState } from 'react';

import { barOption, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, percent, rupees, rupeesShort, shortOutlet } from '../../insights/insightFormat';
import { CellBar, DataTable, GroupName, Section, Switcher, Tiles, type Column } from '../../insights/InsightParts';
import type { AccessoriesInsight, AccessoriesRow, AccessoryDrillItem } from '../../../services/audit-core/uc03PrincipalInsights';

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
type Item = AccessoriesInsight['items']['items'][number];
const DRILLS = [
  { value: 'models', label: 'A model' },
  { value: 'dealers', label: 'A dealership' },
] as const;
type Drill = (typeof DRILLS)[number]['value'];
const gap = (value: number | null) => (value == null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${rupeesShort(Math.abs(value))}`);

/** Accessories on deliveries: who sells them, how much against the same models elsewhere, and what is fitted. */
export default function AccessoriesReport({ data }: { data: AccessoriesInsight }) {
  const [group, setGroup] = useState<Group>('outlets');
  const network = data.network;
  const invoices = data.invoices;
  const rows = data[group];
  const outlets = topBy(data.outlets, (row) => row.deals, 16);
  const models = topBy(data.models, (row) => row.deals, 16);
  const behind = [...data.outlets].filter((row) => (row.gap ?? 0) < 0).sort((a, b) => (a.gap ?? 0) - (b.gap ?? 0)).slice(0, 12);
  const items = topBy(data.items.items, (item) => item.journeys, 18);
  const mostPer = Math.max(...rows.map((row) => row.perDelivery ?? 0), 1);

  // The drill-down: one model, or one dealership, and what its deliveries were fitted with.
  const [drillBy, setDrillBy] = useState<Drill>('models');
  const [drillKey, setDrillKey] = useState('');
  const drillGroups = data.drill?.[drillBy] ?? [];
  const drilled = drillGroups.find((entry) => entry.key === drillKey) ?? drillGroups[0];
  const drillItems = drilled?.items ?? [];
  // The parts the fit rate is split by: a model's dealerships, or a dealership's busiest models.
  const parts = [...new Set(drillItems.flatMap((item) => Object.keys(item.split)))]
    .sort((a, b) => (drillBy === 'models' ? a.localeCompare(b) : 0)).slice(0, drillBy === 'models' ? 6 : 5);
  const drillColumns: Column<AccessoryDrillItem>[] = [
    { key: 'label', label: 'Item', value: (item) => item.label },
    { key: 'fitPercent', label: 'Fitted on', numeric: true, value: (item) => item.fitPercent,
      render: (item) => <CellBar value={item.fitPercent} max={100} display={`${percent(item.fitPercent)} · ${count(item.deliveries)}`} /> },
    { key: 'units', label: 'Units', numeric: true, value: (item) => item.units, render: (item) => count(item.units) },
    { key: 'perUnit', label: 'Per unit', numeric: true, value: (item) => item.perUnit, render: (item) => rupees(item.perUnit) },
    { key: 'value', label: 'Billed', numeric: true, value: (item) => item.value, render: (item) => rupees(item.value) },
    ...parts.map((part): Column<AccessoryDrillItem> => ({
      key: `part-${part}`, label: part, numeric: true, value: (item) => item.split[part] ?? null, render: (item) => percent(item.split[part] ?? null) })),
  ];

  const columns: Column<AccessoriesRow>[] = [
    { key: 'label', label: NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' || group === 'consultants' ? row : { ...row, parent: null }} thinBelow={data.basis.thinBelow} /> },
    { key: 'deals', label: 'Deliveries', numeric: true, value: (row) => row.deals, render: (row) => count(row.deals) },
    { key: 'attachPercent', label: 'Took accessories', numeric: true, value: (row) => row.attachPercent,
      render: (row) => <CellBar value={row.attachPercent} max={100} display={`${percent(row.attachPercent)} · ${count(row.takers)}`} /> },
    { key: 'perDelivery', label: 'Rupees per delivery', numeric: true, value: (row) => row.perDelivery,
      render: (row) => <CellBar value={row.perDelivery} max={mostPer} display={rupees(row.perDelivery)} tone="b" /> },
    { key: 'expectedPerDelivery', label: 'Expected for its models', numeric: true, value: (row) => row.expectedPerDelivery, render: (row) => rupees(row.expectedPerDelivery) },
    { key: 'gap', label: 'Gap, rupees', numeric: true, value: (row) => row.gap,
      render: (row) => <span className={(row.gap ?? 0) < 0 ? 'ins-tag ins-tag--flush is-warning' : undefined}>{gap(row.gap)}</span> },
    { key: 'typicalOfTakers', label: 'Typical bill', numeric: true, value: (row) => row.typicalOfTakers, render: (row) => rupees(row.typicalOfTakers) },
    { key: 'percentOfPrice', label: 'Share of car price', numeric: true, value: (row) => row.percentOfPrice, render: (row) => percent(row.percentOfPrice, 2) },
    { key: 'none', label: 'No accessories', numeric: true, value: (row) => row.none, render: (row) => count(row.none) },
    { key: 'coveredByDiscountPercent', label: 'Covered by discount', numeric: true, value: (row) => row.coveredByDiscountPercent,
      render: (row) => (row.takers ? `${percent(row.coveredByDiscountPercent)} · ${count(row.coveredByDiscount)}` : '—') },
    { key: 'amount', label: 'Accessories billed', numeric: true, value: (row) => row.amount, render: (row) => rupeesShort(row.amount) },
  ];
  const itemColumns: Column<Item>[] = [
    { key: 'label', label: 'Item', value: (item) => item.label },
    { key: 'journeys', label: 'Deliveries fitted', numeric: true, value: (item) => item.journeys, render: (item) => count(item.journeys) },
    { key: 'units', label: 'Units', numeric: true, value: (item) => item.units, render: (item) => count(item.units) },
    { key: 'value', label: 'Billed', numeric: true, value: (item) => item.value, render: (item) => rupees(item.value) },
    { key: 'each', label: 'Per unit', numeric: true, value: (item) => (item.units ? item.value / item.units : null), render: (item) => rupees(item.units ? item.value / item.units : null) },
    ...data.items.topModels.slice(0, 6).map((model): Column<Item> => ({
      key: `model-${model}`, label: model, numeric: true, value: (item) => item.models[model] ?? 0, render: (item) => count(item.models[model] ?? 0),
    })),
  ];

  return (
    <>
      <Tiles label="Accessories on deliveries" items={[
        { label: 'Took accessories', value: percent(network.attachPercent), detail: `${count(network.takers)} of ${count(network.deals)} deliveries`, meter: network.attachPercent },
        { label: 'Rupees per delivery', value: rupees(network.perDelivery), detail: `${rupeesShort(network.amount)} billed in all` },
        { label: 'Typical accessories bill', value: rupees(network.typicalOfTakers), detail: `${percent(network.percentOfPrice, 2)} of the car's price` },
        { label: 'Delivered with no accessories', value: count(network.none), detail: `${percent(network.deals ? (network.none / network.deals) * 100 : null)} of deliveries`, tone: network.none ? 'warning' : 'default' },
        { label: 'Covered by discount', value: percent(network.coveredByDiscountPercent), detail: `${count(network.coveredByDiscount)} takers got back as discount at least what the accessories cost`,
          tone: network.coveredByDiscount ? 'warning' : 'default' },
        { label: 'Charged with no invoice on file', value: count(invoices.chargedNoInvoice), detail: `${count(invoices.withInvoice)} of ${count(invoices.takers)} takers have the accessory invoice`,
          tone: invoices.chargedNoInvoice ? 'warning' : 'default' },
      ]} />

      <div className="ins-grid">
        <Section title="Rupees per delivery by outlet, against its model mix" description="Expected is what the outlet would bill at the network's rupees per delivery for each model it delivers.">
          <Chart label="Accessories per delivery by outlet, actual against expected" height={barsHeight(outlets.length * 1.6, true)}
                 empty="No delivery with a statement in this period."
                 option={outlets.length ? barOption({
                   horizontal: true, format: rupeesShort, categories: outlets.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [
                     { name: 'Billed per delivery', data: outlets.map((row) => row.perDelivery), color: TONE.primary },
                     { name: 'Expected for its models', data: outlets.map((row) => row.expectedPerDelivery), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
        <Section title="Outlets behind their model mix" description="Accessories the same models bring elsewhere on the network, in rupees, that the outlet did not bill.">
          <Chart label="Accessories gap by outlet" height={barsHeight(behind.length)} empty="No outlet is below what its models bring elsewhere in this period."
                 option={behind.length ? barOption({
                   horizontal: true, labels: true, format: rupeesShort, categories: behind.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [{ name: 'Below expected', data: behind.map((row) => Math.abs(row.gap ?? 0)), color: TONE.warning }],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="By model" description="Rupees of accessories per delivery, and the share of the model's deliveries that took any.">
          <Chart label="Accessories per delivery by model" height={barsHeight(models.length)} empty="No delivery with a statement in this period."
                 option={models.length ? barOption({
                   horizontal: true, labels: true, format: rupeesShort, categories: models.map((row) => `${row.label} (${percent(row.attachPercent)})`),
                   series: [{ name: 'Rupees per delivery', data: models.map((row) => row.perDelivery), color: TONE.primary }],
                 }) : null} />
        </Section>
        <Section title="How big the accessories bill is" description="Deliveries by the accessories charged on the statement.">
          <Chart label="Deliveries by accessories value" height={320} empty="No delivery with a statement in this period."
                 option={network.deals ? barOption({
                   labels: true, categories: data.valueBands.map((band) => band.band),
                   series: [{ name: 'Deliveries', data: data.valueBands.map((band) => band.deals), color: TONE.second }],
                 }) : null} />
        </Section>
      </div>

      <Section title="What is fitted most" description={`From the accessory invoices on file: ${count(data.items.itemsSeen)} different items on ${count(data.items.journeysWithInvoice)} deliveries.`}>
        <Chart label="Accessory items by deliveries fitted" height={barsHeight(items.length)} empty="No accessory invoice is on file for these deliveries."
               option={items.length ? barOption({
                 horizontal: true, labels: true, labelWidth: 320, categories: items.map((item) => item.label),
                 series: [{ name: 'Deliveries fitted', data: items.map((item) => item.journeys), color: TONE.primary }],
               }) : null} />
      </Section>

      <Section title="Drill down: what goes on each model, and at each dealership"
               description={drilled
                 ? `${drilled.label}: ${count(drilled.deliveries)} deliveries with an accessory invoice on file, ${count(drilled.itemsSeen)} different items, ${rupeesShort(drilled.value)} billed. Fitted on is the share of those deliveries; the columns after Billed are the same share ${drillBy === 'models' ? 'at each dealership' : 'on each model'}.`
                 : 'Pick a model or a dealership to see the items its deliveries were fitted with.'}
               actions={(
                 <div className="ins-drill">
                   <Switcher label="Drill down by" options={DRILLS} value={drillBy} onChange={(next) => { setDrillBy(next); setDrillKey(''); }} />
                   <div className="ins-field">
                     <label htmlFor="acc-drill" className="ins-visually-hidden">{drillBy === 'models' ? 'Model' : 'Dealership'}</label>
                     <select id="acc-drill" value={drilled?.key ?? ''} onChange={(event) => setDrillKey(event.target.value)}>
                       {drillGroups.map((entry) => <option key={entry.key} value={entry.key}>{`${entry.label} (${count(entry.deliveries)})`}</option>)}
                     </select>
                   </div>
                 </div>
               )}>
        <Chart label={`Items fitted on ${drilled?.label ?? 'the selection'}`} height={barsHeight(drillItems.length)} empty="No accessory invoice is on file for these deliveries."
               option={drillItems.length ? barOption({
                 horizontal: true, labels: true, labelWidth: 320, max: 100, format: (value) => `${value}%`, categories: drillItems.map((item) => item.label),
                 series: [{ name: 'Share of its deliveries fitted with the item', data: drillItems.map((item) => item.fitPercent), color: TONE.primary }],
               }) : null} />
        <DataTable columns={drillColumns} rows={drillItems} rowKey={(item) => item.label} sort={{ key: 'fitPercent', direction: 'desc' }}
                   csvName={`accessory-items-${drillBy === 'models' ? 'model' : 'dealership'}-${(drilled?.label ?? 'all').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                   caption={`Accessory items on ${drilled?.label ?? 'the selection'}`} empty="No accessory invoice is on file for these deliveries." />
      </Section>

      <Section title={`By ${NAME[group].toLowerCase()}`}
               description="Gap is rupees billed above (+) or below (−) what the group's own model mix brings across the network."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'gap', direction: 'asc' }} pageSize={group === 'dealers' ? undefined : 25}
                   csvName={`accessories-on-deliveries-by-${group}`} caption={`Accessories by ${NAME[group].toLowerCase()}`}
                   empty={group === 'consultants' ? `No consultant has ${data.basis.consultantDeals} deliveries with a statement in this period.` : 'No delivery with a statement matches these filters.'}
                   rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <Section title="Items fitted" description="Units by model for the busiest models.">
        <DataTable columns={itemColumns} rows={data.items.items} rowKey={(item) => item.label} sort={{ key: 'journeys', direction: 'desc' }} pageSize={15}
                   csvName="accessory-items-on-deliveries" caption="Accessory items fitted" empty="No accessory invoice is on file for these deliveries." />
      </Section>

      <p className="ins-footnote">
        Of {count(data.basis.statementDeals)} deliveries with the account statement (NDC) on file.
        A delivery with accessories carries {rupees(data.discount.withAccessories.perCar)} of discount per car, one without {rupees(data.discount.withoutAccessories.perCar)}.
        {data.discount.kitDiscountDeals > 0 ? ` ${count(data.discount.kitDiscountDeals)} deliveries carry an accessories-kit discount line (${rupeesShort(data.discount.kitDiscount)}).` : ''}
        {` Invoice check: ${count(invoices.chargedNoInvoice)} statements charge accessories with no accessory invoice on file, ${count(invoices.invoiceNoCharge)} have an invoice and nothing on the statement; of ${count(invoices.compared)} with both, ${count(invoices.agree)} agree within 5%, the statement is higher on ${count(invoices.statementHigher)} and the invoice on ${count(invoices.invoiceHigher)}.`}
      </p>
    </>
  );
}
