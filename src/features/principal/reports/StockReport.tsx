import { useState } from 'react';

import { barOption, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, dayLabel, days, monthLabel, percent, rupees, rupeesShort, shortOutlet } from '../../insights/insightFormat';
import {
  CellBar, DataTable, GROUPING_NAME, GroupName, JourneyLink, Section, Switcher, Tiles, type Column,
} from '../../insights/InsightParts';
import type { OldVehicle, StockInsight, StockRow } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'dealers', label: 'Dealership' },
  { value: 'outlets', label: 'Outlet' },
  { value: 'models', label: 'Model' },
] as const;
type Group = (typeof GROUPS)[number]['value'];
/** Fresh to old: the Carbon blues, then the warning and danger tones for 90 days and above. */
const BAND_COLOURS = ['#a6c8ff', '#4589ff', '#0043ce', TONE.warning, TONE.danger];

/** Stock age: how old the vehicles were when they were delivered, and who is selling older stock. */
export default function StockReport({ data }: { data: StockInsight }) {
  const [group, setGroup] = useState<Group>('dealers');
  const network = data.network;
  const mark = data.basis.oldStockDays;
  const rows = data[group];
  const dealers = [...data.dealers].sort((a, b) => (b.oldPercent ?? 0) - (a.oldPercent ?? 0));
  const outlets = topBy(data.outlets, (row) => row.old, 16);
  const models = topBy(data.models, (row) => row.old, 14);
  const byVolume = topBy(data.models, (row) => row.measured, 16);
  const mostOld = Math.max(...rows.map((row) => row.old), 1);

  const columns: Column<StockRow>[] = [
    { key: 'label', label: GROUPING_NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' ? row : { ...row, parent: null }} thinBelow={data.basis.thinBelow} /> },
    { key: 'measured', label: 'Deliveries measured', numeric: true, value: (row) => row.measured, render: (row) => count(row.measured) },
    { key: 'old', label: `${mark} days and older`, numeric: true, value: (row) => row.old,
      render: (row) => <CellBar value={row.old} max={mostOld} display={`${count(row.old)} · ${percent(row.oldPercent, 1)}`} tone="b" /> },
    { key: 'veryOld', label: '180 days and older', numeric: true, value: (row) => row.veryOld, render: (row) => count(row.veryOld) },
    { key: 'averageAge', label: 'Average age', numeric: true, value: (row) => row.averageAge, render: (row) => days(row.averageAge) },
    { key: 'typicalAge', label: 'Typical age', numeric: true, value: (row) => row.typicalAge, render: (row) => days(row.typicalAge) },
    { key: 'oldestAge', label: 'Oldest', numeric: true, value: (row) => row.oldestAge, render: (row) => days(row.oldestAge) },
    { key: 'oldPerCar', label: 'Discount / older car', numeric: true, value: (row) => row.oldPerCar, render: (row) => rupees(row.oldPerCar) },
    { key: 'freshPerCar', label: 'Discount / fresher car', numeric: true, value: (row) => row.freshPerCar, render: (row) => rupees(row.freshPerCar) },
    { key: 'oldDiscount', label: 'Discount on older stock', numeric: true, value: (row) => row.oldDiscount, render: (row) => rupeesShort(row.oldDiscount) },
  ];

  const oldColumns: Column<OldVehicle>[] = [
    { key: 'ageDays', label: 'Age at sale', numeric: true, value: (row) => row.ageDays, render: (row) => days(row.ageDays) },
    { key: 'model', label: 'Model', value: (row) => row.model,
      render: (row) => (<><span className="ins-primary">{row.model}</span>{row.variant ? <span className="ins-secondary">{row.variant}</span> : null}</>) },
    { key: 'madeMonth', label: 'Made', value: (row) => row.madeMonth, render: (row) => (row.madeMonth ? monthLabel(row.madeMonth) : '—') },
    { key: 'deliveryDate', label: 'Delivered', value: (row) => row.deliveryDate, render: (row) => dayLabel(row.deliveryDate) || '—' },
    { key: 'outlet', label: 'Outlet', value: (row) => `${row.dealer} ${row.outlet}`,
      render: (row) => (<><span className="ins-primary">{shortOutlet(row.outlet, row.dealer)}</span><span className="ins-secondary">{row.dealer}</span></>) },
    { key: 'consultant', label: 'Sales consultant', value: (row) => row.consultant, render: (row) => row.consultant ?? '—' },
    { key: 'dealType', label: 'Deal type', value: (row) => row.dealType },
    { key: 'given', label: 'Discount given', numeric: true, value: (row) => row.given, render: (row) => rupees(row.given) },
    { key: 'reference', label: 'Journey', value: (row) => row.reference,
      render: (row) => <JourneyLink journeyId={row.journeyId}>{row.reference ?? 'Journey 360 →'}</JourneyLink> },
  ];

  return (
    <>
      <Tiles label="Age of the vehicles delivered" items={[
        { label: 'Deliveries measured', value: count(network.measured), detail: `VIN month and invoice date read, of ${count(data.basis.deliveries)}` },
        { label: 'Typical age at sale', value: days(network.typicalAge), detail: `Average ${days(network.averageAge)}` },
        { label: `${mark} days and older`, value: count(network.old), detail: `${percent(network.oldPercent, 1)} of deliveries measured`,
          tone: network.old ? 'warning' : 'default', meter: network.oldPercent },
        { label: '180 days and older', value: count(network.veryOld), detail: `Oldest ${days(network.oldestAge)}`, tone: network.veryOld ? 'danger' : 'default' },
        { label: 'Discount per older car', value: rupees(network.oldPerCar), detail: `Against ${rupees(network.freshPerCar)} on fresher stock`,
          tone: (network.oldPerCar ?? 0) > (network.freshPerCar ?? 0) ? 'warning' : 'default' },
        { label: 'Discount on older stock', value: rupeesShort(network.oldDiscount), detail: `On ${count(network.old)} deliveries` },
      ]} />

      <div className="ins-grid">
        <Section title="Who is selling older stock" description="Each dealership's deliveries by the vehicle's age at sale, as a share of its own deliveries.">
          <Chart label="Share of deliveries by vehicle age band and dealership" height={barsHeight(dealers.length * 1.4, true)}
                 empty="No vehicle age could be read in this period."
                 option={dealers.length ? barOption({
                   horizontal: true, percent: true, categories: dealers.map((row) => `${shortOutlet(row.label)} (${count(row.measured)})`),
                   series: data.bandLabels.map((band, index) => ({
                     name: band, color: BAND_COLOURS[index % BAND_COLOURS.length],
                     data: dealers.map((row) => (row.measured ? Math.round(((row.bands[band] ?? 0) / row.measured) * 1000) / 10 : 0)) })),
                 }) : null} />
        </Section>
        <Section title="Older stock delivered, by outlet" description={`Vehicles ${mark} days and older at the invoice.`}>
          <Chart label="Older vehicles delivered by outlet" height={barsHeight(outlets.length, true)} empty={`No vehicle ${mark} days or older was delivered in this period.`}
                 option={outlets.length ? barOption({
                   horizontal: true, stacked: true, categories: outlets.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [
                     { name: `${mark}–179 days`, data: outlets.map((row) => row.old - row.veryOld), color: TONE.warning },
                     { name: '180 days and older', data: outlets.map((row) => row.veryOld), color: TONE.danger },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="Which models carry it" description={`Vehicles ${mark} days and older at the invoice, by model.`}>
          <Chart label="Older vehicles delivered by model" height={barsHeight(models.length, true)} empty={`No vehicle ${mark} days or older was delivered in this period.`}
                 option={models.length ? barOption({
                   horizontal: true, stacked: true, categories: models.map((row) => `${row.label} (${percent(row.oldPercent)})`),
                   series: [
                     { name: `${mark}–179 days`, data: models.map((row) => row.old - row.veryOld), color: TONE.warning },
                     { name: '180 days and older', data: models.map((row) => row.veryOld), color: TONE.danger },
                   ],
                 }) : null} />
        </Section>
        <Section title="What older stock costs" description="Discount per car by the vehicle's age at sale.">
          <Chart label="Discount per car by vehicle age at sale" height={320} empty="No vehicle age could be read in this period."
                 option={data.discountByAge.some((band) => band.deliveries > 0) ? barOption({
                   format: rupeesShort, labels: true, categories: data.discountByAge.map((band) => `${band.band} (${count(band.deliveries)})`),
                   series: [{ name: 'Discount per car', data: data.discountByAge.map((band) => band.perCar), color: TONE.primary }],
                 }) : null} />
        </Section>
      </div>

      <Section title="Models by vehicle age group" description="Each model's deliveries by the vehicle's age at sale, as a share of that model's deliveries.">
        <Chart label="Share of each model's deliveries by vehicle age band" height={barsHeight(byVolume.length, true)} empty="No vehicle age could be read in this period."
               option={byVolume.length ? barOption({
                 horizontal: true, percent: true, categories: byVolume.map((row) => `${row.label} (${count(row.measured)})`),
                 series: data.bandLabels.map((band, index) => ({
                   name: band, color: BAND_COLOURS[index % BAND_COLOURS.length],
                   data: byVolume.map((row) => (row.measured ? Math.round(((row.bands[band] ?? 0) / row.measured) * 1000) / 10 : 0)) })),
               }) : null} />
      </Section>

      <Section title="When the vehicles delivered were made" description="Deliveries by the month of manufacture the VIN names.">
        <Chart label="Deliveries by the VIN's month of manufacture" height={280} empty="No VIN month could be read in this period."
               option={data.madeMonths.length ? barOption({
                 labels: true, categories: data.madeMonths.map((row) => monthLabel(row.month)),
                 series: [{ name: 'Vehicles delivered', data: data.madeMonths.map((row) => row.vehicles), color: TONE.second }],
               }) : null} />
      </Section>

      <Section title={`By ${GROUPING_NAME[group].toLowerCase()}`} description="The group with the most older stock delivered first."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'old', direction: 'desc' }}
                   csvName={`stock-age-by-${group}`} caption={`Vehicle age at sale by ${GROUPING_NAME[group].toLowerCase()}`}
                   empty="No vehicle age could be read for these filters." rowClass={(row) => (row.thin ? 'is-thin' : undefined)}
                   pageSize={group === 'dealers' ? undefined : 25} />
      </Section>

      <Section title={`Vehicles ${mark} days and older when sold`} description="The oldest first; each opens its Journey.">
        <DataTable columns={oldColumns} rows={data.oldest} rowKey={(row) => row.journeyId} sort={{ key: 'ageDays', direction: 'desc' }} pageSize={10}
                   csvName="older-stock-delivered" caption="Older vehicles delivered" empty={`No vehicle ${mark} days or older was delivered in this period.`} />
      </Section>

      {data.basis.notMeasured > 0 ? (
        <p className="ins-footnote">{count(data.basis.notMeasured)} deliveries are not measured: no readable Mahindra VIN, no invoice or delivery date, or a date before the VIN's month.</p>
      ) : null}
    </>
  );
}
