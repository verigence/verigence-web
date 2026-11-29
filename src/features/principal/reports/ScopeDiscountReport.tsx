import { useState } from 'react';

import { barOption, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, percent, rupees, rupeesShort, shortOutlet, signed } from '../../insights/insightFormat';
import {
  DataTable, GROUPING_NAME, GroupName, Section, Switcher, Tiles, type Column,
} from '../../insights/InsightParts';
import type { ScopeBlock, ScopeDiscountInsight, ScopeRow } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'models', label: 'Model' },
  { value: 'dealers', label: 'Dealership' },
  { value: 'outlets', label: 'Outlet' },
] as const;
type Group = (typeof GROUPS)[number]['value'];

const perCar = (block: ScopeBlock) => (block.deliveries ? rupees(block.perCar) : '—');
const few = (block: ScopeBlock) => (block.deliveries > 0 && block.thin ? <span className="ins-tag" title="Fewer than five deliveries: read the average with care">Few</span> : null);

/** Discount control on deliveries: Inscope against Outscope, model by model. */
export default function ScopeDiscountReport({ data }: { data: ScopeDiscountInsight }) {
  const [group, setGroup] = useState<Group>('models');
  const { inscope, outscope } = data.network;
  const rows = data[group];
  const models = topBy(data.models, (row) => row.deliveries, 16);
  const withExcess = topBy(data.models, (row) => (row.inscope.excess ?? 0) + (row.outscope.excess ?? 0), 14);
  const dealers = data.dealers;
  const kinds = data.byDiscount.filter((row) => (row.inscope ?? 0) + (row.outscope ?? 0) > 0);

  const columns: Column<ScopeRow>[] = [
    { key: 'label', label: GROUPING_NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' ? row : { ...row, parent: null }} /> },
    { key: 'inDeliveries', label: 'Inscope deliveries', numeric: true, value: (row) => row.inscope.deliveries, render: (row) => count(row.inscope.deliveries) },
    { key: 'outDeliveries', label: 'Outscope deliveries', numeric: true, value: (row) => row.outscope.deliveries, render: (row) => count(row.outscope.deliveries) },
    { key: 'inPerCar', label: 'Inscope discount / car', numeric: true, value: (row) => row.inscope.perCar, render: (row) => <>{perCar(row.inscope)}{few(row.inscope)}</> },
    { key: 'outPerCar', label: 'Outscope discount / car', numeric: true, value: (row) => row.outscope.perCar, render: (row) => <>{perCar(row.outscope)}{few(row.outscope)}</> },
    { key: 'gap', label: 'Outscope over Inscope', numeric: true, value: (row) => row.perCarGap,
      render: (row) => (row.perCarGap == null ? '—' : `${row.perCarGap > 0 ? '+' : row.perCarGap < 0 ? '−' : ''}${rupees(Math.abs(row.perCarGap))}`) },
    { key: 'inPercent', label: 'Inscope % of ex-showroom', numeric: true, value: (row) => row.inscope.givenPercent, render: (row) => percent(row.inscope.givenPercent, 2) },
    { key: 'outPercent', label: 'Outscope % of ex-showroom', numeric: true, value: (row) => row.outscope.givenPercent, render: (row) => percent(row.outscope.givenPercent, 2) },
    { key: 'inExcess', label: 'Inscope excess', numeric: true, value: (row) => row.inscope.excess,
      render: (row) => (row.inscope.excessDeals ? `${rupees(row.inscope.excess)} · ${count(row.inscope.excessDeals)}` : '—') },
    { key: 'outExcess', label: 'Outscope excess', numeric: true, value: (row) => row.outscope.excess,
      render: (row) => (row.outscope.excessDeals ? `${rupees(row.outscope.excess)} · ${count(row.outscope.excessDeals)}` : '—') },
  ];

  return (
    <>
      <Tiles label="Inscope against Outscope" items={[
        { label: 'Inscope discount per car', value: perCar(inscope), detail: `${count(inscope.deliveries)} deliveries · ${percent(inscope.givenPercent, 2)} of ex-showroom` },
        { label: 'Outscope discount per car', value: perCar(outscope), detail: `${count(outscope.deliveries)} deliveries · ${percent(outscope.givenPercent, 2)} of ex-showroom`,
          tone: (data.network.perCarGap ?? 0) > 0 ? 'warning' : 'default' },
        { label: 'Outscope over Inscope', value: data.network.perCarGap == null ? '—' : rupees(data.network.perCarGap),
          detail: inscope.perCar && data.network.perCarGap != null ? `${signed((data.network.perCarGap / inscope.perCar) * 100, 0)}% per car` : 'More discount on each Outscope car' },
        { label: 'Inscope excess discount', value: rupeesShort(inscope.excess), detail: `${count(inscope.excessDeals)} deliveries · ${rupees(inscope.excessPerCar)} per car`,
          tone: inscope.excessDeals ? 'danger' : 'default' },
        { label: 'Outscope excess discount', value: rupeesShort(outscope.excess), detail: `${count(outscope.excessDeals)} deliveries · ${rupees(outscope.excessPerCar)} per car`,
          tone: outscope.excessDeals ? 'danger' : 'default' },
        { label: 'Deliveries over entitlement', value: `${percent(inscope.excessDealsPercent)} / ${percent(outscope.excessDealsPercent)}`, detail: 'Inscope / Outscope' },
      ]} />

      <div className="ins-grid">
        <Section title="Average discount per car, by model" description="Every discount line of the Deal, over all the model's deliveries of that Deal Type.">
          <Chart label="Average discount per car by model, Inscope against Outscope" height={barsHeight(models.length * 1.6, true)}
                 empty="No delivery with a deal sheet in this period."
                 option={models.length ? barOption({
                   horizontal: true, format: rupeesShort, categories: models.map((row) => row.label),
                   series: [
                     { name: 'Inscope', data: models.map((row) => (row.inscope.deliveries ? row.inscope.perCar : null)), color: TONE.primary },
                     { name: 'Outscope', data: models.map((row) => (row.outscope.deliveries ? row.outscope.perCar : null)), color: TONE.warning },
                   ],
                 }) : null} />
        </Section>
        <Section title="Excess discount, by model" description="What was given above entitlement: the Deal's over-entitlement lines.">
          <Chart label="Excess discount by model, Inscope and Outscope" height={barsHeight(withExcess.length, true)}
                 empty="No delivery in this period is over entitlement."
                 option={withExcess.length ? barOption({
                   horizontal: true, stacked: true, format: rupeesShort, categories: withExcess.map((row) => row.label),
                   series: [
                     { name: 'Inscope', data: withExcess.map((row) => row.inscope.excess ?? 0), color: TONE.primary },
                     { name: 'Outscope', data: withExcess.map((row) => row.outscope.excess ?? 0), color: TONE.warning },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="By dealership" description="Discount per car, and the excess per car, on each side.">
          <Chart label="Discount per car by dealership" height={320} empty="No delivery with a deal sheet in this period."
                 option={dealers.length ? barOption({
                   format: rupeesShort, categories: dealers.map((row) => shortOutlet(row.label)),
                   series: [
                     { name: 'Inscope discount / car', data: dealers.map((row) => row.inscope.perCar), color: TONE.primary },
                     { name: 'Outscope discount / car', data: dealers.map((row) => row.outscope.perCar), color: TONE.warning },
                     { name: 'Inscope excess / car', data: dealers.map((row) => row.inscope.excessPerCar), color: TONE.second },
                     { name: 'Outscope excess / car', data: dealers.map((row) => row.outscope.excessPerCar), color: TONE.danger },
                   ],
                 }) : null} />
        </Section>
        <Section title="Discount by the vehicle's age at sale" description={`Discount per car, by days from the VIN's month of manufacture to the invoice. ${data.basis.oldStockDays} days is the Outscope mark.`}>
          <Chart label="Discount per car by vehicle age at sale" height={320} empty="No vehicle age could be read in this period."
                 option={data.ageBands.some((band) => band.deliveries > 0) ? barOption({
                   format: rupeesShort, categories: data.ageBands.map((band) => `${band.band} (${count(band.deliveries)})`),
                   series: [
                     { name: 'Discount per car', data: data.ageBands.map((band) => band.perCar), color: TONE.primary },
                     { name: 'Excess per car', data: data.ageBands.map((band) => band.excessPerCar), color: TONE.danger },
                   ],
                 }) : null} />
        </Section>
      </div>

      <Section title="Which discount it is" description="Rupees given under each discount, Inscope and Outscope.">
        <Chart label="Discount given by type, Inscope and Outscope" height={barsHeight(kinds.length, true)} empty="No discount in this period."
               option={kinds.length ? barOption({
                 horizontal: true, stacked: true, format: rupeesShort, labelWidth: 260, categories: kinds.map((row) => row.label),
                 series: [
                   { name: 'Inscope', data: kinds.map((row) => row.inscope ?? 0), color: TONE.primary },
                   { name: 'Outscope', data: kinds.map((row) => row.outscope ?? 0), color: TONE.warning },
                 ],
               }) : null} />
      </Section>

      <Section title={`By ${GROUPING_NAME[group].toLowerCase()}`}
               description="Excess shows the rupees over entitlement and the number of deliveries carrying it."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'outDeliveries', direction: 'desc' }}
                   csvName={`inscope-outscope-discount-by-${group}`} caption={`Inscope and Outscope discount by ${GROUPING_NAME[group].toLowerCase()}`}
                   empty="No delivery with a deal sheet matches these filters." pageSize={group === 'dealers' ? undefined : 25} />
      </Section>

      <p className="ins-footnote">
        Of {count(data.basis.billedDeliveries)} deliveries with the dealer's statement or cost sheet on file.
        {data.basis.withoutDealSheet > 0 ? ` ${count(data.basis.withoutDealSheet)} deliveries have none yet.` : ''}
        {data.basis.otherScope > 0 ? ` ${count(data.basis.otherScope)} are MR, Lease, Bulk or have no Deal Type yet and are on neither side.` : ''}
      </p>
    </>
  );
}
