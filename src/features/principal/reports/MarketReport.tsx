import { barOption, lineOption, SERIES, TONE } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, dayLabel, monthLabel, percent, signed } from '../../insights/insightFormat';
import { DataTable, Section, Tiles, type Column } from '../../insights/InsightParts';
import type { GrowthChange, GrowthDealer, MarketInsight, TerritoryRow } from '../../../services/audit-core/uc03PrincipalInsights';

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

const points = (value: number | null | undefined) => (value == null ? '—' : `${signed(value, 1)} pt`);
const shortMonth = (month: string) => monthLabel(month).split(' ')[0];
/** What a segment is called in a heading (the source's own category is in the description). */
const SEGMENT_SHORT: Record<string, string> = { PV: 'cars and SUVs', CV: 'light goods vehicles' };

interface DealerMonthRow {
  key: string; dealer: string; month: string; units: number; verigence: number; register: number | null;
  home: number | null; share: number | null; standing: string;
}
interface ChangeRow extends GrowthChange { key: string; dealer: string }

/** Growth: the state market against the same months last year, the maker inside it, and each
 *  dealership inside the maker. */
function GrowthSection({ data }: { data: MarketInsight }) {
  const growth = data.growth!;
  const maker = data.basis.homeMaker;
  const place = data.state?.geography ?? 'the state';
  const months = growth.months.map(shortMonth);
  const lines = [...growth.dealers, ...(growth.all ? [growth.all] : [])];
  // The share chart draws the months at least one dealership is measured in.
  const ownMonths = [...new Set(growth.dealers.flatMap((dealer) => dealer.months.filter((_month, index) => dealer.sharePercent[index] != null)))].sort();
  const standing = (dealer: GrowthDealer, index: number) => (
    dealer.months[index] === growth.monthToDate ? 'To date' : dealer.measured[index] ? 'Whole month' : 'Part month');
  const dealerRows: DealerMonthRow[] = lines.flatMap((dealer) => dealer.months.map((month, index) => ({
    key: `${dealer.dealer}-${month}`, dealer: dealer.dealer, month, units: dealer.units[index],
    verigence: dealer.verigence[index], register: dealer.register[index], home: dealer.homeUnits[index],
    share: dealer.sharePercent[index], standing: standing(dealer, index),
  })));
  const changeRows: ChangeRow[] = lines.flatMap((dealer) => dealer.changes.map((row) => ({ ...row, key: `${dealer.dealer}-${row.to}`, dealer: dealer.dealer })));
  const toDate = lines.filter((dealer) => dealer.monthToDate);

  const dealerColumns: Column<DealerMonthRow>[] = [
    { key: 'dealer', label: 'Dealership', value: (row) => row.dealer },
    { key: 'month', label: 'Month', value: (row) => row.month, render: (row) => monthLabel(row.month) },
    { key: 'units', label: 'Deliveries', numeric: true, value: (row) => row.units, render: (row) => count(row.units) },
    { key: 'verigence', label: 'In Verigence', numeric: true, value: (row) => row.verigence, render: (row) => count(row.verigence) },
    { key: 'register', label: 'In the DMS register', numeric: true, value: (row) => row.register, render: (row) => (row.register == null ? '—' : count(row.register)) },
    { key: 'home', label: `Maker registered in ${place}`, numeric: true, value: (row) => row.home, render: (row) => count(row.home) },
    { key: 'share', label: 'Share of the maker', numeric: true, value: (row) => row.share, render: (row) => percent(row.share, 1) },
    { key: 'standing', label: 'Record', value: (row) => row.standing,
      render: (row) => (row.standing === 'Part month' ? <span className="ins-tag ins-tag--flush is-warning">Part month</span> : row.standing) },
  ];
  const changeColumns: Column<ChangeRow>[] = [
    { key: 'dealer', label: 'Dealership', value: (row) => row.dealer },
    { key: 'months', label: 'Months', value: (row) => row.to, render: (row) => `${monthLabel(row.from)} to ${monthLabel(row.to)}` },
    { key: 'units', label: 'Deliveries', numeric: true, value: (row) => row.units[1], render: (row) => `${count(row.units[0])} to ${count(row.units[1])}` },
    { key: 'dealerPercent', label: 'Dealership', numeric: true, value: (row) => row.dealerPercent, render: (row) => change(row.dealerPercent) },
    { key: 'homePercent', label: `Maker in ${place}`, numeric: true, value: (row) => row.homePercent, render: (row) => change(row.homePercent) },
    { key: 'marketPercent', label: `${place} market`, numeric: true, value: (row) => row.marketPercent, render: (row) => change(row.marketPercent) },
    { key: 'marketEffect', label: 'From the market', numeric: true, value: (row) => row.marketEffect, render: (row) => points(row.marketEffect) },
    { key: 'homeShareEffect', label: 'From the maker\'s share', numeric: true, value: (row) => row.homeShareEffect, render: (row) => points(row.homeShareEffect) },
    { key: 'ownShareEffect', label: 'From its own share', numeric: true, value: (row) => row.ownShareEffect,
      render: (row) => <span className={row.ownShareEffect < 0 ? 'ins-tag ins-tag--flush is-warning' : undefined}>{points(row.ownShareEffect)}</span> },
  ];

  return (
    <>
      {growth.segments.map((segment) => {
        const movers = segment.makers.filter((row) => row.sharePoints != null);
        return (
          <div key={segment.segment}>
            <div className="ins-grid">
              <Section title={`${place} ${SEGMENT_SHORT[segment.segment] ?? segment.label}: growth on last year`}
                       description={`${segment.label}. Registrations each month of ${growth.year} against the same month of ${growth.lastYear}; above the line is growth.`}>
                <Chart label={`${segment.segment} growth on last year, maker and market`} height={300} empty="No figure on file."
                       option={lineOption({
                         categories: months, zero: true, format: (value) => `${signed(value, 1)}%`,
                         series: [{ name: maker, data: segment.homeYoyPercent, color: TONE.danger },
                           { name: `${place} market`, data: segment.marketYoyPercent, color: TONE.neutral, dashed: true }],
                       })} />
              </Section>
              <Section title={`${maker}: share of ${place} ${SEGMENT_SHORT[segment.segment] ?? segment.label}`}
                       description={`Of ${segment.totalLabel.charAt(0).toLowerCase()}${segment.totalLabel.slice(1)}. ${growth.year} against ${growth.lastYear}, month by month.`}>
                <Chart label={`${segment.segment} maker share this year and last`} height={300} empty="No figure on file."
                       option={lineOption({
                         categories: months, format: (value) => `${value}%`, labels: true,
                         series: [{ name: growth.year, data: segment.sharePercent, color: TONE.danger },
                           { name: growth.lastYear, data: segment.shareLastYearPercent, color: TONE.neutral, dashed: true }],
                       })} />
              </Section>
            </div>
            <Section title={`${place} ${SEGMENT_SHORT[segment.segment] ?? segment.label}: who gained share and who lost it`}
                     description={`Share of ${monthLabel(growth.months[0])} to ${monthLabel(growth.through)} registrations against the same months of ${growth.lastYear}, in percentage points.`}>
              <Chart label={`${segment.segment} share gained or lost by maker`} height={barsHeight(movers.length, true)} empty="No figure on file."
                     option={movers.length ? barOption({
                       horizontal: true, stacked: true, labelWidth: 150, categories: movers.map((row) => row.maker), format: (value) => `${signed(value, 1)} pt`,
                       series: [{ name: 'Gained', color: TONE.good, data: movers.map((row) => ((row.sharePoints ?? 0) > 0 ? row.sharePoints : null)) },
                         { name: 'Lost', color: TONE.warning, data: movers.map((row) => ((row.sharePoints ?? 0) <= 0 ? row.sharePoints : null)) }],
                     }) : null} />
              <DataTable
                columns={[
                  { key: 'maker', label: 'Maker', value: (row) => row.maker, render: (row) => (row.home ? <span className="ins-primary">{row.maker}</span> : row.maker) },
                  { key: 'units', label: `Registered, ${growth.year}`, numeric: true, value: (row) => row.units, render: (row) => count(row.units) },
                  { key: 'lastYear', label: `Same months, ${growth.lastYear}`, numeric: true, value: (row) => row.lastYear, render: (row) => count(row.lastYear) },
                  { key: 'yoyPercent', label: 'Growth', numeric: true, value: (row) => row.yoyPercent, render: (row) => change(row.yoyPercent) },
                  { key: 'sharePercent', label: 'Share', numeric: true, value: (row) => row.sharePercent, render: (row) => percent(row.sharePercent, 1) },
                  { key: 'sharePoints', label: 'Share, on last year', numeric: true, value: (row) => row.sharePoints, render: (row) => points(row.sharePoints) },
                ]}
                rows={segment.makers} rowKey={(row) => row.maker} sort={{ key: 'units', direction: 'desc' }} csvName={`makers-${segment.segment.toLowerCase()}-growth`}
                caption={`${segment.label}: makers, this year against last`} empty="No figure on file." />
            </Section>
          </div>
        );
      })}

      <Section title={`Each dealership inside ${maker} in ${place}`}
               description="Of every vehicle the maker registered in the state that month, the part each dealership delivered. Deliveries are the larger of the two records, Verigence and the dealership's DMS delivery register; a share is worked out for whole months only.">
        <Chart label="Dealership share of the maker's state registrations by month" height={300} empty="No dealership has a whole month on record yet."
               option={dealerRows.some((row) => row.share != null) ? barOption({
                 categories: ownMonths.map((month) => monthLabel(month)), format: (value) => `${value}%`,
                 series: growth.dealers.map((dealer, index) => ({
                   name: dealer.dealer, color: SERIES[index % SERIES.length],
                   data: ownMonths.map((month) => dealer.sharePercent[dealer.months.indexOf(month)] ?? null) })),
               }) : null} />
        <DataTable columns={dealerColumns} rows={dealerRows} rowKey={(row) => row.key} csvName="dealerships-inside-the-maker"
                   caption="Each dealership's deliveries against the maker's state registrations" empty="No delivery on record yet." />
      </Section>

      <Section title="Where each dealership's change came from"
               description="A dealership's deliveries are the state's registrations, times the maker's share of them, times the dealership's share of the maker. The three parts add up to its change.">
        <DataTable columns={changeColumns} rows={changeRows} rowKey={(row) => row.key} csvName="dealership-change-parts"
                   caption="Each dealership's change between whole months, and its three parts"
                   empty="No dealership has two whole months on record yet; the first comparison comes when this month closes." />
        {toDate.length ? (
          <p className="ins-footnote">
            This month so far: {toDate.map((dealer) => {
              const now = dealer.monthToDate!;
              const before = now.previousSameDays == null || !now.previousMonth ? '' : `, against ${count(now.previousSameDays)} on the same days of ${monthLabel(now.previousMonth)}`;
              return `${dealer.dealer} ${count(now.units)} on ${shortMonth(now.month)} 1 to ${now.throughDay}${before}`;
            }).join('; ')}. A festival that falls in one month and not the other moves this comparison.
          </p>
        ) : null}
      </Section>
    </>
  );
}

/** District by district: the maker's share where its customers live, and the dealerships' part of it. */
function TerritorySection({ data }: { data: MarketInsight }) {
  const territory = data.territory!;
  const maker = territory.homeMaker;
  const dealers = [...new Set(territory.districts.flatMap((row) => row.dealers.map((dealer) => dealer.dealer)))].sort();
  const largest = [...territory.districts].sort((a, b) => b.pv.market - a.pv.market).slice(0, 14);
  const month = monthLabel(territory.month);
  const columns: Column<TerritoryRow>[] = [
    { key: 'district', label: 'District', value: (row) => row.district,
      render: (row) => (<><span className="ins-primary">{row.district}</span><span className="ins-secondary">{row.offices.join(', ')}</span></>) },
    { key: 'market', label: `Cars registered, ${territory.year}`, numeric: true, value: (row) => row.pv.market, render: (row) => count(row.pv.market) },
    { key: 'home', label: 'Maker cars', numeric: true, value: (row) => row.pv.home, render: (row) => count(row.pv.home) },
    { key: 'share', label: 'Car share', numeric: true, value: (row) => row.pv.sharePercent, render: (row) => percent(row.pv.sharePercent, 1) },
    { key: 'sharePoints', label: 'On last year', numeric: true, value: (row) => row.pv.sharePoints,
      render: (row) => <span className={(row.pv.sharePoints ?? 0) <= -2 ? 'ins-tag ins-tag--flush is-warning' : undefined}>{points(row.pv.sharePoints)}</span> },
    { key: 'homeYoy', label: 'Maker cars, growth', numeric: true, value: (row) => row.pv.homeYoyPercent, render: (row) => change(row.pv.homeYoyPercent) },
    { key: 'cvHome', label: 'Maker goods vehicles', numeric: true, value: (row) => row.cv.home, render: (row) => count(row.cv.home) },
    { key: 'cvShare', label: 'Goods share', numeric: true, value: (row) => row.cv.sharePercent, render: (row) => percent(row.cv.sharePercent, 1) },
    { key: 'cvPoints', label: 'On last year', numeric: true, value: (row) => row.cv.sharePoints, render: (row) => points(row.cv.sharePoints) },
    { key: 'monthHome', label: `Maker registered, ${month}`, numeric: true, value: (row) => row.monthHome, render: (row) => count(row.monthHome) },
    { key: 'deliveries', label: `Dealerships delivered, ${month}`, numeric: true, value: (row) => row.deliveries, render: (row) => count(row.deliveries) },
    { key: 'shareOfHome', label: 'Share of the maker', numeric: true, value: (row) => row.shareOfHomePercent, render: (row) => percent(row.shareOfHomePercent, 1) },
    ...dealers.map((dealer): Column<TerritoryRow> => ({
      key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.dealers.find((entry) => entry.dealer === dealer)?.deliveries ?? 0,
      render: (row) => count(row.dealers.find((entry) => entry.dealer === dealer)?.deliveries ?? 0) })),
  ];
  return (
    <Section title="District by district"
             description={`Where the customers live: ${maker}'s share of the cars registered in each district this year against last, and the dealerships' ${month} deliveries to that district's customers against the maker's registrations there.`}>
      <Chart label="Maker share of cars by district, this year and last" height={barsHeight(largest.length, true)} empty="No district on file."
             option={largest.length ? barOption({
               horizontal: true, labelWidth: 150, categories: largest.map((row) => row.district), format: (value) => `${value}%`,
               reference: territory.state.pv.sharePercent == null ? undefined : { value: territory.state.pv.sharePercent, label: 'State' },
               series: [{ name: territory.year, color: TONE.danger, data: largest.map((row) => row.pv.sharePercent) },
                 { name: String(Number(territory.year) - 1), color: TONE.quiet, data: largest.map((row) => row.pv.shareLastYearPercent) }],
             }) : null} />
      <DataTable columns={columns} rows={territory.districts} rowKey={(row) => row.district} sort={{ key: 'market', direction: 'desc' }} pageSize={15}
                 csvName="districts-maker-share-and-dealership-deliveries" caption="Districts: the maker's share and the dealerships' deliveries" empty="No district on file." />
      <p className="ins-footnote">
        A delivery is placed by the customer's KYC address: {count(territory.coverage.withDistrict)} of {count(territory.coverage.deliveries)} deliveries
        in Verigence for {month} carry one. A vehicle is registered some days after it is delivered, and at the office its owner chooses, so a
        district's share is a guide and can pass 100% in a month.
      </p>
    </Section>
  );
}

interface StateRow { key: string; month: string; segment: string; home: number | null; homeShare: number | null; dealerships: number | null; share: number | null; byDealer: Record<string, string> }

/** The state: the maker's registrations there by month, and each dealership's deliveries as a share of them. */
function StateSection({ data }: { data: MarketInsight }) {
  const state = data.state!;
  const label = (month: string) => `${monthLabel(month)}${month === state.monthToDate ? ' (to date)' : ''}`;
  // The chart draws the latest year on file; the years before it are in the growth sections.
  const year = state.months[state.months.length - 1]?.slice(0, 4);
  const drawn = state.months.map((month, index) => ({ month, index })).filter((entry) => entry.month.startsWith(year));
  const dealers = [...new Set(state.segments.flatMap((segment) => segment.dealers.map((dealer) => dealer.dealer)))];
  const rows: StateRow[] = state.segments.flatMap((segment) => state.months.map((month, index) => ({
    key: `${segment.segment}-${month}`, month, segment: segment.segment, home: segment.home[index], homeShare: segment.homeSharePercent[index],
    dealerships: segment.dealerships[index], share: segment.dealershipsSharePercent[index],
    byDealer: Object.fromEntries(segment.dealers.map((dealer) => [dealer.dealer,
      dealer.units[index] == null ? '—' : `${count(dealer.units[index])}${dealer.sharePercent[index] == null ? '' : ` · ${percent(dealer.sharePercent[index], 1)}`}`])),
  }))).filter((row) => row.dealerships != null);
  const columns: Column<StateRow>[] = [
    { key: 'month', label: 'Month', value: (row) => row.month, render: (row) => label(row.month) },
    { key: 'segment', label: 'Segment', value: (row) => row.segment, render: (row) => SEGMENT_NAME[row.segment] ?? row.segment },
    { key: 'home', label: `${data.basis.homeMaker} registered in ${state.geography}`, numeric: true, value: (row) => row.home, render: (row) => count(row.home) },
    { key: 'homeShare', label: 'Maker share', numeric: true, value: (row) => row.homeShare, render: (row) => percent(row.homeShare, 1) },
    { key: 'dealerships', label: 'Dealerships\' deliveries', numeric: true, value: (row) => row.dealerships, render: (row) => count(row.dealerships) },
    { key: 'share', label: 'Share of the maker\'s registrations', numeric: true, value: (row) => row.share, render: (row) => percent(row.share, 1) },
    ...dealers.map((dealer): Column<StateRow> => ({ key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.byDealer[dealer] ?? '—' })),
  ];
  return (
    <>
      <div className="ins-grid">
        {state.segments.map((segment) => (
          <Section key={segment.segment} title={`${state.geography}: ${segment.label}`}
                   description={`Registrations by maker and month (VAHAN). ${data.basis.homeMaker} is drawn in red.`}>
            <Chart label={`${state.geography} ${segment.segment} registrations by maker and month`} height={340} empty="No figure on file."
                   option={barOption({
                     stacked: true, categories: drawn.map((entry) => label(entry.month)),
                     series: segment.makers.slice(0, 7).map((maker, index) => ({
                       name: maker.maker, color: maker.maker === data.basis.homeMaker ? TONE.danger : SERIES[(index + 1) % SERIES.length],
                       data: drawn.map((entry) => maker.units[entry.index]) })),
                   })} />
          </Section>
        ))}
      </div>
      <Section title={`Each dealership against ${data.basis.homeMaker} in ${state.geography}`}
               description="By segment: a dealership's deliveries and their share of the maker's registrations in the state that month (whole months only). A guide: a vehicle is registered some days after delivery.">
        <DataTable columns={columns} rows={rows} rowKey={(row) => row.key} csvName="dealerships-against-state-registrations"
                   caption="Dealership deliveries against the maker's state registrations" empty="No month has both deliveries and registrations yet." />
        <p className="ins-footnote">
          Read on {dayLabel(state.collectedOn)} from the <a className="ins-link" href={state.source.url} target="_blank" rel="noreferrer">VAHAN dashboard</a>: {state.source.title}.
        </p>
      </Section>
    </>
  );
}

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
      label: `${basis.homeMaker} ${name}, all India`, value: latest ? count(latest.value) : '—',
      detail: latest && home ? `${label(data.months[latest.index])} · ${change(home.changePercent[latest.index])} on the month · ${percent(home.sharePercent[latest.index], 2)} share` : 'No figure published',
    };
  };

  const growth = data.growth;
  const cars = growth?.segments.find((segment) => segment.segment === 'PV');
  const goods = growth?.segments.find((segment) => segment.segment === 'CV');
  const together = growth ? growth.all ?? growth.dealers[0] : undefined;
  const through = together && growth ? together.months.indexOf(growth.through) : -1;
  const place = data.state?.geography ?? 'the state';
  const span = growth ? `${shortMonth(growth.months[0])} to ${monthLabel(growth.through)}` : '';

  return (
    <>
      {growth && cars ? (
        <Tiles label={`${place}: ${monthLabel(growth.months[0])} to ${monthLabel(growth.through)} against the same months of ${growth.lastYear}`} items={[
          { label: `${place} car market, ${span}`, value: change(cars.ytd.marketYoyPercent),
            detail: `${count(cars.ytd.market)} registered against ${count(cars.ytd.marketLastYear)} in the same months of ${growth.lastYear}` },
          { label: `${basis.homeMaker} cars in ${place}`, value: change(cars.ytd.homeYoyPercent),
            detail: `${count(cars.ytd.home)} · share ${percent(cars.ytd.sharePercent, 1)}, ${points(cars.ytd.sharePoints)} on last year` },
          { label: `${basis.homeMaker} cars, last three months`, value: change(cars.recent.homeYoyPercent),
            detail: `Market ${change(cars.recent.marketYoyPercent)} · share ${points(cars.recent.sharePoints)}`,
            tone: (cars.recent.homeYoyPercent ?? 0) < (cars.recent.marketYoyPercent ?? 0) ? 'warning' : 'default' },
          ...(goods ? [{ label: `${basis.homeMaker} light goods vehicles`, value: change(goods.ytd.homeYoyPercent),
            detail: `Market ${change(goods.ytd.marketYoyPercent)} · share ${percent(goods.ytd.sharePercent, 1)}, ${points(goods.ytd.sharePoints)}` }] : []),
          ...(cars.electric ? [{ label: `${basis.homeMaker} electric cars`, value: change(cars.electric.yoyPercent),
            detail: `${count(cars.electric.units)} registered against ${count(cars.electric.lastYear)}` }] : []),
          { label: `Dealerships, ${monthLabel(growth.through)}`, value: together && through >= 0 ? count(together.units[through]) : '—',
            detail: together && through >= 0 && together.sharePercent[through] != null
              ? `${percent(together.sharePercent[through], 1)} of ${basis.homeMaker}'s ${count(together.homeUnits[through])} registrations in ${place}`
              : 'No whole month on record yet' },
        ]} />
      ) : null}
      {growth ? <GrowthSection data={data} /> : null}
      {data.territory ? <TerritorySection data={data} /> : null}

      <Tiles label="All India: the latest published month" items={[
        tile(pv, 'PV retail'),
        tile(cv, 'CV retail'),
        { label: 'Industry PV retail, all India', value: pv && last(pv.industry) ? count(last(pv.industry)!.value) : '—',
          detail: pv && last(pv.industry) ? `${label(data.months[last(pv.industry)!.index])} · ${change(pv.industryChangePercent[last(pv.industry)!.index])} on the month` : 'No figure published' },
        { label: 'Dealerships\' deliveries', value: latestOwn ? count(latestOwn.value) : '—',
          detail: latestOwn ? label(data.months[latestOwn.index]) : 'No delivery yet' },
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
        <Section title="Each dealership's deliveries by month" description="By delivery month, from the fuller of the two records: deliveries in Verigence and the DMS delivery register.">
          <Chart label="Deliveries by dealership and month" height={300} empty="No delivery yet."
                 option={own.length ? barOption({
                   categories: own.map((month) => label(month)),
                   series: data.dealers.map((dealer, index) => ({
                     name: dealer.dealer, color: SERIES[index % SERIES.length], data: own.map((month) => dealer.total[at(month)] ?? null) })),
                 }) : null} />
        </Section>
      </div>

      {data.state ? <StateSection data={data} /> : null}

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
