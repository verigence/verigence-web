import { barOption, SERIES, TONE } from '../../insights/charts/chartOptions';
import { Chart } from '../../insights/charts/Chart';
import { count, dayLabel, monthLabel, percent, signed } from '../../insights/insightFormat';
import { DataTable, Section, Tiles, type Column } from '../../insights/InsightParts';
import type { MarketInsight } from '../../../services/audit-core/uc03PrincipalInsights';

const SEGMENT_NAME: Record<string, string> = { PV: 'Passenger vehicles', CV: 'Commercial vehicles', Other: 'Model not set' };

interface MonthRow {
  key: string;
  month: string;
  segment: string;
  industry: number | null;
  industryChange: number | null;
  maker: number | null;
  makerChange: number | null;
  share: number | null;
  dealerships: number | null;
  dealershipsChange: number | null;
  perThousand: number | null;
}

const last = <T,>(values: (T | null)[]): { index: number; value: T } | null => {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index];
    if (value != null) return { index, value };
  }
  return null;
};
const change = (value: number | null | undefined) => (value == null ? '—' : `${signed(value, 1)}%`);

/** The market: the maker's and the industry's published retail, beside each dealership's deliveries. */
export default function MarketReport({ data }: { data: MarketInsight }) {
  const basis = data.basis;
  const label = (month: string) => `${monthLabel(month)}${month === basis.monthToDate ? ' (to date)' : ''}`;
  const published = data.months.filter((month) => basis.publishedMonths.includes(month));
  const own = data.months.filter((month) => basis.deliveryMonths.includes(month));
  const at = (month: string) => data.months.indexOf(month);
  const pv = data.home.find((row) => row.segment === 'PV');
  const cv = data.home.find((row) => row.segment === 'CV');
  const ownTotal = data.months.map((_month, index) => {
    const sum = data.dealers.reduce((total, dealer) => total + (dealer.total[index] ?? 0), 0);
    return sum || null;
  });
  const latestOwn = last(ownTotal);

  const rows: MonthRow[] = data.home.flatMap((home) => data.months.map((month, index) => ({
    key: `${home.segment}-${month}`, month, segment: home.segment, industry: home.industry[index], industryChange: home.industryChangePercent[index],
    maker: home.units[index], makerChange: home.changePercent[index], share: home.sharePercent[index],
    dealerships: home.dealerships[index], dealershipsChange: home.dealershipsChangePercent[index], perThousand: home.perThousand[index],
  }))).filter((row) => row.industry != null || row.dealerships != null);

  const columns: Column<MonthRow>[] = [
    { key: 'month', label: 'Month', value: (row) => row.month, render: (row) => label(row.month) },
    { key: 'segment', label: 'Segment', value: (row) => row.segment, render: (row) => SEGMENT_NAME[row.segment] ?? row.segment },
    { key: 'industry', label: 'Industry retail', numeric: true, value: (row) => row.industry, render: (row) => count(row.industry) },
    { key: 'industryChange', label: 'Industry, on month', numeric: true, value: (row) => row.industryChange, render: (row) => change(row.industryChange) },
    { key: 'maker', label: `${basis.homeMaker} retail`, numeric: true, value: (row) => row.maker, render: (row) => count(row.maker) },
    { key: 'makerChange', label: 'Maker, on month', numeric: true, value: (row) => row.makerChange, render: (row) => change(row.makerChange) },
    { key: 'share', label: 'Maker share', numeric: true, value: (row) => row.share, render: (row) => percent(row.share, 2) },
    { key: 'dealerships', label: 'Dealerships\' deliveries', numeric: true, value: (row) => row.dealerships, render: (row) => count(row.dealerships) },
    { key: 'dealershipsChange', label: 'Dealerships, on month', numeric: true, value: (row) => row.dealershipsChange, render: (row) => change(row.dealershipsChange) },
    { key: 'perThousand', label: 'Per 1,000 the maker retailed', numeric: true, value: (row) => row.perThousand,
      render: (row) => (row.perThousand == null ? '—' : row.perThousand.toFixed(2)) },
  ];

  const tile = (home: MarketInsight['home'][number] | undefined, name: string) => {
    const latest = home ? last(home.units) : null;
    return {
      label: `${basis.homeMaker} ${name}`, value: latest ? count(latest.value) : '—',
      detail: latest && home ? `${label(data.months[latest.index])} · ${change(home.changePercent[latest.index])} on the month · ${percent(home.sharePercent[latest.index], 2)} share` : 'No figure published',
    };
  };

  return (
    <>
      <Tiles label="The latest published month, and the dealerships'" items={[
        tile(pv, 'PV retail'),
        tile(cv, 'CV retail'),
        { label: 'Industry PV retail', value: pv && last(pv.industry) ? count(last(pv.industry)!.value) : '—',
          detail: pv && last(pv.industry) ? `${label(data.months[last(pv.industry)!.index])} · ${change(pv.industryChangePercent[last(pv.industry)!.index])} on the month` : 'No figure published' },
        { label: 'Dealerships\' deliveries', value: latestOwn ? count(latestOwn.value) : '—',
          detail: latestOwn ? `${label(data.months[latestOwn.index])} · VIN on file` : 'No delivery yet' },
        { label: 'Months in both', value: count(basis.monthsInBoth.length),
          detail: basis.monthsInBoth.length ? basis.monthsInBoth.map((month) => monthLabel(month)).join(', ') : 'None yet' },
        { label: 'Figures read on', value: dayLabel(basis.collectedOn) || '—', detail: `${basis.geography}, FADA from VAHAN registrations` },
      ]} />

      <div className="ins-grid">
        {data.industry.map((segment) => (
          <Section key={segment.segment} title={`${SEGMENT_NAME[segment.segment] ?? segment.segment}: retail by maker`}
                   description={`${basis.geography}, registrations by month. A maker is drawn for the months its figure was published.`}>
            <Chart label={`${segment.segment} retail by maker and month`} height={320} empty="No figure published."
                   option={published.length ? barOption({
                     categories: published.map((month) => monthLabel(month)),
                     series: segment.makers.slice(0, 6).map((maker, index) => ({
                       name: maker.maker, color: maker.maker === basis.homeMaker ? TONE.danger : SERIES[index % SERIES.length],
                       data: published.map((month) => maker.units[segment.months.indexOf(month)] ?? null) })),
                   }) : null} />
          </Section>
        ))}
      </div>

      <div className="ins-grid">
        <Section title={`${basis.homeMaker}: share of the market`} description="The maker's share of retail registrations, passenger and commercial.">
          <Chart label="Maker market share by month" height={300} empty="No figure published."
                 option={published.length ? barOption({
                   categories: published.map((month) => monthLabel(month)), format: (value) => `${value}%`,
                   series: data.home.map((home, index) => ({
                     name: SEGMENT_NAME[home.segment] ?? home.segment, color: index === 0 ? TONE.second : TONE.primary,
                     data: published.map((month) => home.sharePercent[at(month)] ?? null) })),
                 }) : null} />
        </Section>
        <Section title="Each dealership's deliveries by month" description="Deliveries in Verigence (VIN on file) by delivery month.">
          <Chart label="Deliveries by dealership and month" height={300} empty="No delivery yet."
                 option={own.length ? barOption({
                   categories: own.map((month) => label(month)),
                   series: data.dealers.map((dealer, index) => ({
                     name: dealer.dealer, color: SERIES[index % SERIES.length], data: own.map((month) => dealer.total[at(month)] ?? null) })),
                 }) : null} />
        </Section>
      </div>

      <Section title="Month on month: the industry, the maker and the dealerships"
               description={`On month is the change from the month before. Nothing is worked out from a month with fewer than ${basis.minUnits} units.`}>
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} csvName="market-and-dealerships-by-month"
                   caption="Industry, maker and dealership figures by month" empty="No figure published." />
      </Section>

      <Section title="Where the figures come from" description="FADA's monthly Vehicle Retail Data, as published; each month's source.">
        <ul className="ins-sources">
          {data.sources.map((source) => (
            <li key={`${source.month}-${source.segment}`}>
              {monthLabel(source.month)} · {source.segment}: <a className="ins-link" href={source.url} target="_blank" rel="noreferrer">{source.title}</a>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
