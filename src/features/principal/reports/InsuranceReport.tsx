import { useState } from 'react';

import { barOption, SERIES, TONE, topBy } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, monthLabel, percent, rupees, rupeesShort, shortOutlet, signed } from '../../insights/insightFormat';
import { CellBar, DataTable, GroupName, Section, Switcher, Tiles, type Column } from '../../insights/InsightParts';
import { categorySplitOption, dealerCategoryOption } from '../../insights/vehicleCategory';
import type { DeliveredInsuranceInsight, InsuranceRow, OutsideAgentRow } from '../../../services/audit-core/uc03PrincipalInsights';

const GROUPS = [
  { value: 'outlets', label: 'Outlet' },
  { value: 'dealers', label: 'Dealership' },
  { value: 'models', label: 'Model' },
  { value: 'customerTypes', label: 'Customer type' },
  { value: 'priceBands', label: 'Price band' },
  { value: 'districts', label: 'District' },
  { value: 'consultants', label: 'Consultant' },
] as const;
type Group = (typeof GROUPS)[number]['value'];
const NAME: Record<Group, string> = {
  outlets: 'Outlet', dealers: 'Dealership', models: 'Model', customerTypes: 'Customer type', priceBands: 'Price band',
  districts: 'District', consultants: 'Sales consultant',
};

/** Insurance on deliveries: where the policies go outside, what that costs, and why. */
export default function InsuranceReport({ data }: { data: DeliveredInsuranceInsight }) {
  const [group, setGroup] = useState<Group>('outlets');
  const network = data.network;
  const check = data.statementCheck;
  const rows = data[group];
  const outlets = topBy(data.outlets, (row) => row.deals, 16);
  const lostByModel = topBy(data.models, (row) => row.lostPremium ?? 0, 14).filter((row) => (row.lostPremium ?? 0) > 0);
  const rateByModel = topBy(data.models, (row) => row.deals, 14).filter((row) => row.inhouseRate != null || row.outsideRate != null);
  const insurers = data.insurers.slice(0, 14);
  const covers = data.covers.slice(0, 12);
  const months = data.months.filter((row) => row.key !== '-');
  const mostLost = Math.max(...rows.map((row) => row.lostPremium ?? 0), 1);
  const cheaper = network.inhouseRate && network.outsideRate ? (1 - network.outsideRate / network.inhouseRate) * 100 : null;

  // PV, CV and EV apart (product owner 2026-12-23), in the order the report sends them.
  const categories = data.categories ?? [];
  const categoryNotSet = data.basis.categoryNotSet ?? 0;
  const mostLostInCategory = Math.max(...categories.map((row) => row.lostPremium ?? 0), 1);
  const categoryColumns: Column<InsuranceRow>[] = [
    { key: 'label', label: 'Category', value: (row) => row.label,
      render: (row) => <span className="ins-nowrap"><GroupName row={{ ...row, parent: data.categoryNames?.[row.key] ?? null }} thinBelow={data.basis.thinBelow} /></span> },
    { key: 'deals', label: 'Deliveries', numeric: true, value: (row) => row.deals, render: (row) => count(row.deals) },
    { key: 'inhousePercent', label: 'In-house', numeric: true, value: (row) => row.inhousePercent,
      render: (row) => <CellBar value={row.inhousePercent} max={100} display={`${percent(row.inhousePercent)} · ${count(row.inhouse)}`} /> },
    { key: 'outside', label: 'Outside', numeric: true, value: (row) => row.outside, render: (row) => count(row.outside) },
    { key: 'noPolicy', label: 'No policy', numeric: true, value: (row) => row.noPolicy, render: (row) => count(row.noPolicy) },
    { key: 'inhousePremium', label: 'In-house premium', numeric: true, value: (row) => row.inhousePremium, render: (row) => rupeesShort(row.inhousePremium) },
    { key: 'lostPremium', label: 'Premium not written in-house', numeric: true, value: (row) => row.lostPremium,
      render: (row) => <CellBar value={row.lostPremium} max={mostLostInCategory} display={rupeesShort(row.lostPremium)} tone="b" /> },
    { key: 'inhouseRate', label: 'In-house rate', numeric: true, value: (row) => row.inhouseRate, render: (row) => percent(row.inhouseRate, 2) },
    { key: 'outsideRate', label: 'Outside rate', numeric: true, value: (row) => row.outsideRate, render: (row) => percent(row.outsideRate, 2) },
  ];

  const agents = data.outsideAgents ?? [];
  const agentDealers = [...new Set(agents.flatMap((row) => Object.keys(row.byDealer)))].sort();
  const leadingAgents = agents.filter((row) => row.key !== 'none').slice(0, 15);
  const mostAgentPolicies = Math.max(...agents.map((row) => row.policies), 1);
  const outsideWithPolicy = agents.reduce((sum, row) => sum + row.policies, 0);
  const agentColumns: Column<OutsideAgentRow>[] = [
    { key: 'agent', label: 'Agent on the policy', value: (row) => row.agent,
      render: (row) => (<><span className="ins-primary">{row.agent}</span>{row.codes.length ? <span className="ins-secondary">Code {row.codes.join(', ')}</span> : null}</>) },
    { key: 'policies', label: 'Outside policies', numeric: true, value: (row) => row.policies,
      render: (row) => <CellBar value={row.policies} max={mostAgentPolicies} display={`${count(row.policies)} · ${percent(outsideWithPolicy ? (row.policies / outsideWithPolicy) * 100 : null)}`} tone="b" /> },
    { key: 'premium', label: 'Premium', numeric: true, value: (row) => row.premium, render: (row) => rupeesShort(row.premium) },
    { key: 'insurers', label: 'Insurer', value: (row) => row.insurers[0]?.insurer ?? '',
      render: (row) => row.insurers.slice(0, 2).map((entry) => `${entry.insurer} (${count(entry.policies)})`).join(', ') || '—' },
    { key: 'outlets', label: 'Outlets', value: (row) => row.outlets[0]?.outlet ?? '',
      render: (row) => row.outlets.slice(0, 3).map((entry) => `${shortOutlet(entry.outlet, row.dealers[0])} (${count(entry.policies)})`).join(', ') || '—' },
    ...agentDealers.map((dealer): Column<OutsideAgentRow> => ({
      key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.byDealer[dealer] ?? 0, render: (row) => count(row.byDealer[dealer] ?? 0) })),
  ];

  const columns: Column<InsuranceRow>[] = [
    { key: 'label', label: NAME[group], value: (row) => row.label,
      render: (row) => <GroupName row={group === 'outlets' || group === 'consultants' ? row : { ...row, parent: null }} thinBelow={data.basis.thinBelow} /> },
    { key: 'deals', label: 'Deliveries', numeric: true, value: (row) => row.deals, render: (row) => count(row.deals) },
    { key: 'inhousePercent', label: 'In-house', numeric: true, value: (row) => row.inhousePercent,
      render: (row) => <CellBar value={row.inhousePercent} max={100} display={`${percent(row.inhousePercent)} · ${count(row.inhouse)}`} /> },
    { key: 'expectedPercent', label: 'Expected for its models', numeric: true, value: (row) => row.expectedPercent, render: (row) => percent(row.expectedPercent) },
    { key: 'gapPolicies', label: 'Gap, policies', numeric: true, value: (row) => row.gapPolicies,
      render: (row) => <span className={row.gapPolicies <= -5 ? 'ins-tag ins-tag--flush is-warning' : undefined}>{signed(row.gapPolicies, 0)}</span> },
    { key: 'outside', label: 'Outside', numeric: true, value: (row) => row.outside, render: (row) => count(row.outside) },
    { key: 'lostPremium', label: 'Premium not written in-house', numeric: true, value: (row) => row.lostPremium,
      render: (row) => <CellBar value={row.lostPremium} max={mostLost} display={rupeesShort(row.lostPremium)} tone="b" /> },
    { key: 'typicalInhousePremium', label: 'Typical in-house premium', numeric: true, value: (row) => row.typicalInhousePremium, render: (row) => rupees(row.typicalInhousePremium) },
    { key: 'typicalOutsidePremium', label: 'Typical outside premium', numeric: true, value: (row) => row.typicalOutsidePremium, render: (row) => rupees(row.typicalOutsidePremium) },
    { key: 'inhouseRate', label: 'In-house rate', numeric: true, value: (row) => row.inhouseRate, render: (row) => percent(row.inhouseRate, 2) },
    { key: 'outsideRate', label: 'Outside rate', numeric: true, value: (row) => row.outsideRate, render: (row) => percent(row.outsideRate, 2) },
  ];

  return (
    <>
      <Tiles label="In-house against outside" items={[
        { label: 'Insured in-house', value: percent(network.inhousePercent), detail: `${count(network.inhouse)} of ${count(network.deals)} deliveries`, meter: network.inhousePercent },
        { label: 'Insured outside', value: count(network.outside), detail: `${count(network.noPolicy)} of them with no policy on file`, tone: network.outside ? 'warning' : 'default' },
        { label: 'Premium not written in-house', value: rupeesShort(network.lostPremium), detail: 'Outside policies at each model\'s typical in-house premium', tone: 'danger' },
        { label: 'Premium, share of car price', value: `${percent(network.inhouseRate, 2)} / ${percent(network.outsideRate, 2)}`,
          detail: cheaper != null ? `In-house / outside · outside is ${percent(cheaper)} cheaper` : 'In-house / outside' },
        { label: 'In-house premium written', value: rupeesShort(network.inhousePremium), detail: `Typical policy ${rupees(network.typicalInhousePremium)}` },
        { label: 'Statement above the policy', value: count(check.statementHigher),
          detail: check.statementHigher ? `${rupeesShort(check.statementHigherAmount)} more than the policies' premium · ${count(check.compared)} compared` : `${count(check.compared)} in-house policies compared`,
          tone: check.statementHigher ? 'warning' : 'default' },
      ]} />

      <div className="ins-grid">
        <Section title="Insurance by vehicle category: PV, CV and EV"
                 description="Passenger, commercial and electric vehicles apart: each bar is that category's deliveries with a statement, insured in-house, outside (a policy on file), or with no policy on file.">
          <Chart label="Insurance share by vehicle category" height={300}
                 empty="No delivery with a statement in this period."
                 option={categorySplitOption(categories.map((row) => ({
                   label: row.label, deals: row.deals, inhouse: row.inhouse, outside: row.outside - row.noPolicy, noPolicy: row.noPolicy })))} />
        </Section>
        <Section title="In-house share by dealership and category" description="Each dealership's PV, CV and EV side by side.">
          <Chart label="In-house insurance share by dealership and vehicle category" height={300}
                 empty="No delivery with a statement in this period."
                 option={dealerCategoryOption(data.dealerCategories ?? [])} />
        </Section>
      </div>

      <Section title="PV, CV and EV: in-house against outside"
               description={`The category is the price masters' for the vehicle's model.${categoryNotSet ? ` ${count(categoryNotSet)} ${categoryNotSet === 1 ? 'delivery has' : 'deliveries have'} no model identified yet and ${categoryNotSet === 1 ? 'is' : 'are'} listed as "Category not set".` : ''}`}>
        <DataTable columns={categoryColumns} rows={categories} rowKey={(row) => row.key} csvName="insurance-on-deliveries-by-vehicle-category"
                   caption="Insurance by vehicle category" empty="No delivery with a statement matches these filters."
                   rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <div className="ins-grid">
        <Section title="In-house share by outlet, against its model mix" description="Expected is what the outlet would write in-house at the network's rate for each model it delivers.">
          <Chart label="In-house insurance share by outlet, actual against expected" height={barsHeight(outlets.length * 1.6, true)}
                 empty="No delivery with a statement in this period."
                 option={outlets.length ? barOption({
                   horizontal: true, format: (value) => `${value}%`, max: 100, categories: outlets.map((row) => shortOutlet(row.label, row.parent ?? undefined)),
                   series: [
                     { name: 'In-house', data: outlets.map((row) => row.inhousePercent), color: TONE.primary },
                     { name: 'Expected for its models', data: outlets.map((row) => row.expectedPercent), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
        <Section title="Premium not written in-house, by model" description="Outside policies priced at the model's typical in-house premium.">
          <Chart label="Premium not written in-house by model" height={barsHeight(lostByModel.length)} empty="Every delivery in this period is insured in-house."
                 option={lostByModel.length ? barOption({
                   horizontal: true, labels: true, format: rupeesShort, categories: lostByModel.map((row) => `${row.label} (${count(row.outside)})`),
                   series: [{ name: 'Premium not written in-house', data: lostByModel.map((row) => row.lostPremium), color: TONE.danger }],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="What each side pays" description="Premium as a share of the billed ex-showroom, by model: the dealership's policy against the one bought outside.">
          <Chart label="Premium rate by model, in-house against outside" height={barsHeight(rateByModel.length * 1.6, true)} empty="No premium could be set against a price in this period."
                 option={rateByModel.length ? barOption({
                   horizontal: true, format: (value) => `${value}%`, categories: rateByModel.map((row) => row.label),
                   series: [
                     { name: 'In-house', data: rateByModel.map((row) => row.inhouseRate), color: TONE.primary },
                     { name: 'Outside', data: rateByModel.map((row) => row.outsideRate), color: TONE.warning },
                   ],
                 }) : null} />
        </Section>
        <Section title="Who writes the policies" description="Insurers on these deliveries: written through the dealership, and bought outside.">
          <Chart label="Policies by insurer, in-house and outside" height={barsHeight(insurers.length, true)} empty="No policy on file in this period."
                 option={insurers.length ? barOption({
                   horizontal: true, stacked: true, labelWidth: 220, categories: insurers.map((row) => row.insurer),
                   series: [
                     { name: 'In-house', data: insurers.map((row) => row.inhouse), color: TONE.good },
                     { name: 'Outside', data: insurers.map((row) => row.outside), color: TONE.warning },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="Add-on covers sold" description={`Share of policies carrying each cover: ${count(data.basis.coversReadInhouse)} in-house and ${count(data.basis.coversReadOutside)} outside policies had their add-ons read.`}>
          <Chart label="Add-on covers, in-house against outside" height={barsHeight(covers.length * 1.6, true)} empty="No add-on was read from a policy in this period."
                 option={covers.length ? barOption({
                   horizontal: true, format: (value) => `${value}%`, max: 100, categories: covers.map((row) => row.cover),
                   series: [
                     { name: 'In-house', data: covers.map((row) => row.inhousePercent), color: TONE.primary },
                     { name: 'Outside', data: covers.map((row) => row.outsidePercent), color: TONE.warning },
                   ],
                 }) : null} />
        </Section>
        <Section title="In-house share by month" description="By delivery month.">
          <Chart label="In-house insurance share by delivery month" height={300} empty="No delivery with a statement in this period."
                 option={months.length ? barOption({
                   labels: true, format: (value) => `${value}%`, max: 100, categories: months.map((row) => `${monthLabel(row.key)} (${count(row.deals)})`),
                   series: [{ name: 'In-house', data: months.map((row) => row.inhousePercent), color: TONE.primary }],
                   reference: network.inhousePercent != null ? { value: network.inhousePercent, label: 'All' } : undefined,
                 }) : null} />
        </Section>
      </div>

      <Section title="Outside agents: who took the policies"
               description="The agent or intermediary printed on each outside policy, most policies first, and whose deliveries they were on. An agent who keeps appearing at one dealership or outlet is a standing arrangement, not a customer's own choice.">
        <Chart label="Outside policies by agent and dealership" height={barsHeight(leadingAgents.length, true)} empty="No outside policy names an agent in this period."
               option={leadingAgents.length ? barOption({
                 horizontal: true, stacked: true, labelWidth: 240, categories: leadingAgents.map((row) => row.agent),
                 series: agentDealers.map((dealer, index) => ({ name: dealer, color: SERIES[index % SERIES.length], data: leadingAgents.map((row) => row.byDealer[dealer] ?? 0) })),
               }) : null} />
        <DataTable columns={agentColumns} rows={agents} rowKey={(row) => row.key} sort={{ key: 'policies', direction: 'desc' }} pageSize={15}
                   csvName="insurance-outside-agents" caption="Outside agents on these deliveries" empty="No outside policy is on file in this period." />
      </Section>

      <Section title={`By ${NAME[group].toLowerCase()}`}
               description="Gap is in-house policies above (+) or below (−) what the group's own model mix brings across the network."
               actions={<Switcher label="Group by" options={GROUPS} value={group} onChange={setGroup} />}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} sort={{ key: 'lostPremium', direction: 'desc' }} pageSize={group === 'dealers' ? undefined : 25}
                   csvName={`insurance-on-deliveries-by-${group}`} caption={`Insurance by ${NAME[group].toLowerCase()}`}
                   empty={group === 'consultants' ? `No consultant has ${data.basis.consultantDeals} deliveries with a statement in this period.` : 'No delivery with a statement matches these filters.'}
                   rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <p className="ins-footnote">
        Of {count(data.basis.statementDeals)} deliveries with the account statement (NDC) on file.
        {data.basis.withoutStatement > 0 ? ` ${count(data.basis.withoutStatement)} deliveries have no statement yet and are not counted.` : ''}
        {check.compared > 0 ? ` On ${count(check.equal)} of ${count(check.compared)} in-house policies the statement's charge equals the policy's premium; on ${count(check.statementHigher)} it is higher (typically by ${rupees(check.typicalHigher)}) and on ${count(check.statementLower)} lower.` : ''}
      </p>
    </>
  );
}
