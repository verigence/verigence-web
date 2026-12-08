import { useState } from 'react';

import { barOption, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, percent, rupees, rupeesShort, shortOutlet } from '../../insights/insightFormat';
import { DataTable, GroupName, Section, Switcher, Tiles, type Column } from '../../insights/InsightParts';
import type { BuyerProfile, BuyerRow, BuyersInsight } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'models', label: 'Model' },
  { value: 'categories', label: 'Category' },
  { value: 'dealers', label: 'Dealership' },
  { value: 'outlets', label: 'Outlet' },
] as const;
type Group = (typeof GROUPS)[number]['value'];
const NAME: Record<Group, string> = { models: 'Model', categories: 'Category', dealers: 'Dealership', outlets: 'Outlet' };
/** Young to old: light to dark, so a model's bar reads as its age mix at a glance. */
const AGE_COLOURS = ['#a6c8ff', '#4589ff', '#0f62fe', '#0043ce', '#001d6c'];
type GroupProfile = BuyerProfile & { group: string };
const share = (row: BuyerRow, band: string) => (row.deliveries ? Math.round(((row.bands[band] ?? 0) / row.deliveries) * 1000) / 10 : 0);
const years = (value: number | null) => (value == null ? '—' : `${value} yrs`);

/** Buyers: the customer's age group (and gender) by model, and what each age group takes with the car. */
export default function BuyersReport({ data }: { data: BuyersInsight }) {
  const [group, setGroup] = useState<Group>('models');
  const basis = data.basis;
  const groups = data.groups;
  const rows = data[group];
  const models = topBy(data.models, (row) => row.deliveries, 16);
  const biggest = [...groups].sort((a, b) => b.deliveries - a.deliveries)[0];
  const women = data.genders.find((row) => row.gender === 'Women');
  const men = data.genders.find((row) => row.gender === 'Men');
  const known = (women?.deliveries ?? 0) + (men?.deliveries ?? 0);
  const groupLabels = groups.map((row) => `${row.group} (${count(row.deliveries)})`);

  const columns: Column<BuyerRow>[] = [
    { key: 'label', label: NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' ? row : { ...row, parent: null }} thinBelow={basis.thinBelow} /> },
    { key: 'deliveries', label: 'Deliveries', numeric: true, value: (row) => row.deliveries, render: (row) => count(row.deliveries) },
    { key: 'typicalAge', label: 'Typical age', numeric: true, value: (row) => row.typicalAge, render: (row) => years(row.typicalAge) },
    ...data.ageGroups.map((band): Column<BuyerRow> => ({
      key: `band-${band}`, label: band, numeric: true, value: (row) => share(row, band),
      render: (row) => `${percent(share(row, band))} · ${count(row.bands[band] ?? 0)}`,
    })),
    { key: 'under36Percent', label: 'Under 36', numeric: true, value: (row) => row.under36Percent, render: (row) => percent(row.under36Percent) },
    { key: 'over45Percent', label: 'Over 45', numeric: true, value: (row) => row.over45Percent, render: (row) => percent(row.over45Percent) },
    { key: 'femalePercent', label: 'Women', numeric: true, value: (row) => row.femalePercent, render: (row) => percent(row.femalePercent) },
  ];
  const profileColumns: Column<GroupProfile>[] = [
    { key: 'group', label: 'Age group', value: (row) => row.group },
    { key: 'deliveries', label: 'Deliveries', numeric: true, value: (row) => row.deliveries, render: (row) => `${count(row.deliveries)} · ${percent(row.sharePercent)}` },
    { key: 'commercialPercent', label: 'Commercial vehicles', numeric: true, value: (row) => row.commercialPercent, render: (row) => percent(row.commercialPercent) },
    { key: 'electricPercent', label: 'Electric', numeric: true, value: (row) => row.electricPercent, render: (row) => percent(row.electricPercent) },
    { key: 'typicalExShowroom', label: 'Typical ex-showroom', numeric: true, value: (row) => row.typicalExShowroom, render: (row) => rupees(row.typicalExShowroom) },
    { key: 'financedPercent', label: 'Financed', numeric: true, value: (row) => row.financedPercent, render: (row) => percent(row.financedPercent) },
    { key: 'inhouseInsurancePercent', label: 'In-house insurance', numeric: true, value: (row) => row.inhouseInsurancePercent, render: (row) => percent(row.inhouseInsurancePercent) },
    { key: 'extendedWarrantyPercent', label: 'Extended warranty', numeric: true, value: (row) => row.extendedWarrantyPercent, render: (row) => percent(row.extendedWarrantyPercent) },
    { key: 'accessoriesPerDelivery', label: 'Accessories / delivery', numeric: true, value: (row) => row.accessoriesPerDelivery, render: (row) => rupees(row.accessoriesPerDelivery) },
    { key: 'discountPerCar', label: 'Discount / car', numeric: true, value: (row) => row.discountPerCar, render: (row) => rupees(row.discountPerCar) },
    { key: 'topModels', label: 'Buys most', value: (row) => row.topModels[0]?.model,
      render: (row) => row.topModels.slice(0, 3).map((model) => `${model.model} (${count(model.deliveries)})`).join(', ') || '—' },
  ];

  return (
    <>
      <Tiles label="Individual customers" items={[
        { label: 'Customers with age read', value: count(basis.withAge), detail: `${percent(basis.individuals ? (basis.withAge / basis.individuals) * 100 : null)} of ${count(basis.individuals)} Individual deliveries`,
          meter: basis.individuals ? (basis.withAge / basis.individuals) * 100 : null },
        { label: 'Typical age', value: years(data.network.typicalAge), detail: 'In the year of delivery' },
        { label: 'Largest age group', value: biggest?.deliveries ? biggest.group : '—', detail: biggest?.deliveries ? `${percent(biggest.sharePercent)} of buyers · buys most ${biggest.topModels[0]?.model ?? '—'}` : 'No age read' },
        { label: 'Under 36', value: percent(basis.withAge ? ((groups[0]?.deliveries ?? 0) + (groups[1]?.deliveries ?? 0)) / basis.withAge * 100 : null),
          detail: `Over 45: ${percent(basis.withAge ? ((groups[3]?.deliveries ?? 0) + (groups[4]?.deliveries ?? 0)) / basis.withAge * 100 : null)}` },
        { label: 'Women buyers', value: percent(known ? ((women?.deliveries ?? 0) / known) * 100 : null), detail: `${count(women?.deliveries ?? 0)} of ${count(known)} with gender read` },
        { label: 'Not in these figures', value: count(basis.notIndividuals + basis.withoutAge), detail: `${count(basis.notIndividuals)} Corporate / Company, ${count(basis.withoutAge)} with no date of birth read` },
      ]} />

      <div className="ins-grid">
        <Section title="Age groups by model" description="Each model's buyers by age group, as a share of that model's deliveries.">
          <Chart label="Share of each model's buyers by age group" height={barsHeight(models.length, true)} empty="No customer age could be read in this period."
                 option={models.length ? barOption({
                   horizontal: true, percent: true, categories: models.map((row) => `${row.label} (${count(row.deliveries)})`),
                   series: data.ageGroups.map((band, index) => ({ name: band, color: AGE_COLOURS[index % AGE_COLOURS.length], data: models.map((row) => share(row, band)) })),
                 }) : null} />
        </Section>
        <Section title="Typical buyer's age by model" description="The middle age of the model's buyers.">
          <Chart label="Typical buyer age by model" height={barsHeight(models.length)} empty="No customer age could be read in this period."
                 option={models.length ? barOption({
                   horizontal: true, labels: true, format: (value) => `${value}`, categories: models.map((row) => row.label),
                   series: [{ name: 'Typical age', data: models.map((row) => row.typicalAge), color: TONE.second }],
                   reference: data.network.typicalAge != null ? { value: data.network.typicalAge, label: 'All' } : undefined,
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="What each age group takes" description="Share of the age group's deliveries (with a statement) that took each.">
          <Chart label="Products taken by age group" height={320} empty="No customer age could be read in this period."
                 option={basis.withAge ? barOption({
                   format: (value) => `${value}%`, max: 100, categories: groupLabels,
                   series: [
                     { name: 'Financed', data: groups.map((row) => row.financedPercent), color: TONE.primary },
                     { name: 'In-house insurance', data: groups.map((row) => row.inhouseInsurancePercent), color: TONE.good },
                     { name: 'Extended warranty', data: groups.map((row) => row.extendedWarrantyPercent), color: TONE.second },
                     { name: 'Commercial vehicle', data: groups.map((row) => row.commercialPercent), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
        <Section title="What each age group spends and is given" description="Accessories per delivery and discount per car, by age group.">
          <Chart label="Accessories and discount by age group" height={320} empty="No customer age could be read in this period."
                 option={basis.withAge ? barOption({
                   format: rupeesShort, categories: groupLabels,
                   series: [
                     { name: 'Accessories per delivery', data: groups.map((row) => row.accessoriesPerDelivery), color: TONE.primary },
                     { name: 'Discount per car', data: groups.map((row) => row.discountPerCar), color: TONE.warning },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="Age groups by dealership" description="Each dealership's buyers by age group, as a share of its own deliveries.">
          <Chart label="Share of each dealership's buyers by age group" height={barsHeight(data.dealers.length * 1.4, true)} empty="No customer age could be read in this period."
                 option={data.dealers.length ? barOption({
                   horizontal: true, percent: true, categories: data.dealers.map((row) => `${shortOutlet(row.label)} (${count(row.deliveries)})`),
                   series: data.ageGroups.map((band, index) => ({ name: band, color: AGE_COLOURS[index % AGE_COLOURS.length], data: data.dealers.map((row) => share(row, band)) })),
                 }) : null} />
        </Section>
        <Section title="Women buyers by model" description="Share of the model's buyers, where the Aadhaar's gender was read.">
          <Chart label="Share of women buyers by model" height={barsHeight(models.length)} empty="No gender could be read in this period."
                 option={models.some((row) => row.femalePercent != null) ? barOption({
                   horizontal: true, labels: true, format: (value) => `${value}%`, categories: models.map((row) => row.label),
                   series: [{ name: 'Women', data: models.map((row) => row.femalePercent), color: TONE.second }],
                 }) : null} />
        </Section>
      </div>

      <Section title="Age groups" description="Who they are and what they take; product and discount figures are on deliveries with the statement or deal sheet on file.">
        <DataTable columns={profileColumns} rows={groups} rowKey={(row) => row.group} csvName="buyers-by-age-group" caption="Buyers by age group"
                   empty="No customer age could be read in this period." />
      </Section>

      <Section title={`By ${NAME[group].toLowerCase()}`} description="Each age group as a share of the row's deliveries, and the count beside it."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'deliveries', direction: 'desc' }} pageSize={group === 'dealers' || group === 'categories' ? undefined : 25}
                   csvName={`buyer-age-by-${group}`} caption={`Buyer age by ${NAME[group].toLowerCase()}`}
                   empty="No customer age could be read for these filters." rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <p className="ins-footnote">
        Men: {count(men?.deliveries ?? 0)} buyers, typical age {years(men?.typicalAge ?? null)}, typical ex-showroom {rupees(men?.typicalExShowroom)}, accessories {rupees(men?.accessoriesPerDelivery)} per delivery.
        Women: {count(women?.deliveries ?? 0)} buyers, typical age {years(women?.typicalAge ?? null)}, typical ex-showroom {rupees(women?.typicalExShowroom)}, accessories {rupees(women?.accessoriesPerDelivery)} per delivery.
      </p>
    </>
  );
}
