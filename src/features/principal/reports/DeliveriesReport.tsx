import { useState } from 'react';

import { barOption, SERIES, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, days, monthLabel, percent, rupees, rupeesShort, shortOutlet } from '../../insights/insightFormat';
import {
  CellBar, DataTable, GROUPING_NAME, GroupName, Section, Switcher, Tiles, type Column,
} from '../../insights/InsightParts';
import type { DeliveriesInsight, DeliveryRow } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'dealers', label: 'Dealership' },
  { value: 'outlets', label: 'Outlet' },
  { value: 'models', label: 'Model' },
  { value: 'categories', label: 'Category' },
] as const;
type Group = (typeof GROUPS)[number]['value'];

/** Deliveries: what was delivered (VIN on file), and the bookings still waiting. */
export default function DeliveriesReport({ data }: { data: DeliveriesInsight }) {
  const [group, setGroup] = useState<Group>('dealers');
  const network = data.network;
  const rows = data[group];
  const most = Math.max(...rows.map((row) => row.deliveries), 1);
  const months = data.months.filter((month) => month.deliveries > 0 || month.openBookings > 0);
  const outlets = topBy(data.outlets, (row) => row.deliveries + row.openBookings, 20);
  const models = topBy(data.models, (row) => row.deliveries, 14);

  const columns: Column<DeliveryRow>[] = [
    { key: 'label', label: GROUPING_NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'models' ? { ...row, parent: null } : row} thinBelow={data.basis.thinBelow} /> },
    { key: 'deliveries', label: 'Deliveries', numeric: true, value: (row) => row.deliveries,
      render: (row) => <CellBar value={row.deliveries} max={most} display={`${count(row.deliveries)} · ${percent(row.sharePercent)}`} /> },
    { key: 'inscope', label: 'Inscope', numeric: true, value: (row) => row.inscope, render: (row) => count(row.inscope) },
    { key: 'outscope', label: 'Outscope', numeric: true, value: (row) => row.outscope, render: (row) => count(row.outscope) },
    { key: 'billedValue', label: 'Billed value', numeric: true, value: (row) => row.billedValue, render: (row) => rupeesShort(row.billedValue) },
    { key: 'typicalExShowroom', label: 'Typical ex-showroom', numeric: true, value: (row) => row.typicalExShowroom, render: (row) => rupees(row.typicalExShowroom) },
    { key: 'typicalDaysToDeliver', label: 'Booking to delivery', numeric: true, value: (row) => row.typicalDaysToDeliver,
      render: (row) => (row.daysMeasuredOn ? days(row.typicalDaysToDeliver) : '—') },
    { key: 'openBookings', label: 'Bookings still open', numeric: true, value: (row) => row.openBookings, render: (row) => count(row.openBookings) },
  ];

  return (
    <>
      <Tiles label="Totals" items={[
        { label: 'Deliveries', value: count(network.deliveries), detail: 'Vehicle VIN / chassis on file' },
        { label: 'Inscope', value: count(network.inscope),
          detail: `${percent(network.deliveries ? (network.inscope / network.deliveries) * 100 : null)} of deliveries`,
          meter: network.deliveries ? (network.inscope / network.deliveries) * 100 : null },
        { label: 'Outscope', value: count(network.outscope), detail: 'Booked before 1 Sep, or stock 90 days and older',
          tone: network.outscope > 0 ? 'warning' : 'default' },
        { label: 'Billed value', value: rupeesShort(network.billedValue), detail: `Ex-showroom on ${count(network.billedDeals)} deliveries` },
        { label: 'Booking to delivery', value: network.daysMeasuredOn ? days(network.typicalDaysToDeliver) : '—',
          detail: `Middle of ${count(network.daysMeasuredOn)} deliveries` },
        { label: 'Bookings still open', value: count(network.openBookings), detail: 'Live bookings not delivered yet' },
      ]} />

      <div className="ins-grid">
        <Section title="Deliveries by month" description="By delivery date, split by dealership.">
          <Chart label="Deliveries by month and dealership" height={300} empty="No delivery in this period."
                 option={months.some((month) => month.deliveries > 0) ? barOption({
                   stacked: true, categories: months.map((month) => monthLabel(month.month)),
                   series: data.dealerNames.map((dealer, index) => ({
                     name: dealer, color: SERIES[index % SERIES.length], data: months.map((month) => month.byDealer[dealer] ?? 0) })),
                 }) : null} />
        </Section>
        <Section title="Delivered against still open" description="Deliveries by delivery month; open bookings by the month they were booked.">
          <Chart label="Deliveries and open bookings by month" height={300} empty="Nothing in this period."
                 option={months.length ? barOption({
                   categories: months.map((month) => monthLabel(month.month)),
                   series: [
                     { name: 'Delivered', data: months.map((month) => month.deliveries), color: TONE.good },
                     { name: 'Bookings still open', data: months.map((month) => month.openBookings), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="By outlet" description="Delivered Inscope and Outscope, and what is still to deliver.">
          <Chart label="Deliveries and open bookings by outlet" height={barsHeight(outlets.length, true)}
                 option={outlets.length ? barOption({
                   horizontal: true, stacked: true, categories: outlets.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [
                     { name: 'Inscope', data: outlets.map((row) => row.inscope), color: TONE.good },
                     { name: 'Outscope', data: outlets.map((row) => row.outscope), color: TONE.warning },
                     { name: 'Other deal type', data: outlets.map((row) => row.otherScope), color: TONE.second },
                     { name: 'Bookings still open', data: outlets.map((row) => row.openBookings), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
        <Section title="Deliveries by model" description="The models delivered most, Inscope and Outscope.">
          <Chart label="Deliveries by model" height={barsHeight(models.length, true)}
                 option={models.length ? barOption({
                   horizontal: true, stacked: true, categories: models.map((row) => row.label),
                   series: [
                     { name: 'Inscope', data: models.map((row) => row.inscope), color: TONE.good },
                     { name: 'Outscope', data: models.map((row) => row.outscope), color: TONE.warning },
                     { name: 'Other deal type', data: models.map((row) => row.otherScope), color: TONE.second },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="Days from booking to delivery" description={`Deliveries with a booking date read: ${count(network.daysMeasuredOn)}.`}>
          <Chart label="Deliveries by days from booking to delivery" height={280} empty="No delivery has both dates yet."
                 option={network.daysMeasuredOn ? barOption({
                   categories: data.daysToDeliverBands.map((band) => band.band),
                   series: [{ name: 'Deliveries', data: data.daysToDeliverBands.map((band) => band.deals), color: TONE.second }], labels: true,
                 }) : null} />
        </Section>
        <Section title="Who bought" description="Deliveries by Customer Type.">
          <Chart label="Deliveries by customer type" height={280} empty="No delivery in this period."
                 option={data.customerTypes.length ? barOption({
                   categories: data.customerTypes.map((row) => row.label),
                   series: [{ name: 'Deliveries', data: data.customerTypes.map((row) => row.deliveries), color: TONE.primary }], labels: true,
                 }) : null} />
        </Section>
      </div>

      <Section title={`By ${GROUPING_NAME[group].toLowerCase()}`}
               description="Bookings still open are placed by their booking date; everything else is of deliveries."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'deliveries', direction: 'desc' }}
                   csvName={`deliveries-by-${group}`} caption={`Deliveries by ${GROUPING_NAME[group].toLowerCase()}`}
                   empty="No delivery matches these filters." rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <p className="ins-footnote">
        {dateSources(data.basis)}
        {data.basis.withStatement < data.basis.deliveries ? ` ${count(data.basis.deliveries - data.basis.withStatement)} deliveries have no account statement (NDC) on file yet.` : ''}
        {data.basis.modelNotResolved > 0 ? ` ${count(data.basis.modelNotResolved)} deliveries have no model set yet.` : ''}
        {data.basis.dealTypeNotSet > 0 ? ` ${count(data.basis.dealTypeNotSet)} have no Deal Type yet.` : ''}
      </p>
    </>
  );
}

/** "Delivery date from the gate pass on N deliveries, ..." -- the sources in the order the one
 *  delivery-date rule takes them (gate pass first), naming only those that dated a delivery. */
function dateSources(basis: DeliveriesInsight['basis']): string {
  const parts = ([
    ['the gate pass', basis.dateFromGatePass], ['the DMS delivery dump', basis.dateFromDms ?? 0],
    ['the NDC', basis.dateFromNdc ?? 0], ['the recorded date', basis.dateFromRecord],
    ['the latest receipt', basis.dateFromReceipt ?? 0], ['the day the delivery was started', basis.dateFromStart],
  ] as const).filter(([, n]) => n > 0).map(([label, n], i) => `${label} on ${count(n)}${i === 0 ? ' deliveries' : ''}`);
  if (parts.length === 0) return '';
  const listed = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `Delivery date from ${listed}.`;
}
