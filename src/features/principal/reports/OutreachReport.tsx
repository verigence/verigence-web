import { lazy, Suspense, useState } from 'react';

import { barOption, donutOption, SERIES, TONE } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, dayLabel, percent } from '../../insights/insightFormat';
import { CellBar, DataTable, Notes, Section, Switcher, Tiles, type Column } from '../../insights/InsightParts';
import type { MapCount } from '../../insights/reports/CustomerMap';
import type {
  OutreachInsight, OutreachPinRow, OutreachSplitRow, OutreachView,
} from '../../../services/audit-core/uc03PrincipalInsights';

// The map brings the chart library's map with it: loaded only when this report is opened.
const CustomerMap = lazy(() => import('../../insights/reports/CustomerMap'));

// Product owner 2026-12-09: the outreach is for deliveries and for bookings, and its delivery count
// is the one every other report shows.
const BASES = [
  { value: 'deliveries', label: 'Deliveries' },
  { value: 'bookings', label: 'Bookings (DMS)' },
] as const;
type Basis = (typeof BASES)[number]['value'];

const PIN_SOURCES = [
  { value: 'kyc', label: 'KYC PIN' },
  { value: 'dms', label: 'DMS PIN' },
] as const;
type PinSource = (typeof PIN_SOURCES)[number]['value'];

/** How the server lists a delivery whose own DMS booking is not matched: it has no source to chart. */
const NOT_MATCHED = 'No DMS booking matched';
const DELIVERY_COUNTS: MapCount[] = [{ value: 'journeys', label: 'Deliveries' }];
const BOOKING_COUNTS: MapCount[] = [{ value: 'journeys', label: 'Bookings' }, { value: 'delivered', label: 'Invoiced in the DMS' }];

/** Customer outreach: where the customers are and how they came, for deliveries and for bookings. */
export default function OutreachReport({ data }: { data: OutreachInsight }) {
  const [picked, setBasis] = useState<Basis>('deliveries');
  // Product owner 2026-11-30: the map places the same customers by the DMS PIN or by the KYC PIN.
  const [pinSource, setPinSource] = useState<PinSource>('kyc');
  const basisKey: Basis = picked === 'deliveries' && data.deliveries ? 'deliveries' : 'bookings';
  const ofDeliveries = basisKey === 'deliveries';
  const view: OutreachView = ofDeliveries ? data.deliveries : data;
  const basis = view.basis;
  const many = ofDeliveries ? 'deliveries' : 'DMS bookings';
  const Many = ofDeliveries ? 'Deliveries' : 'Bookings';

  const kyc = view.kycMap;
  const byKyc = pinSource === 'kyc' && kyc != null;
  const pinName = byKyc ? 'KYC PIN' : 'DMS PIN';
  const mapData = byKyc ? { ...view.map, cells: kyc.cells, localities: kyc.localities, offMap: kyc.offMap } : view.map;
  const placedRows = byKyc ? kyc.districts : view.districts;
  const pinRows = byKyc ? kyc.pins : view.pins;
  const dealers = view.dealerNames;
  const districts = placedRows.slice(0, 18);
  // The charts of how the customer came draw the rows the DMS says something about; the table lists all.
  const said = (rows: OutreachSplitRow[]) => rows.filter((row) => row.key !== NOT_MATCHED);
  const sources = said(view.sources).slice(0, 17);
  const matched = ofDeliveries ? basis.inDms : basis.bookings;
  const mostPin = Math.max(...pinRows.map((row) => row.bookings), 1);
  const mostSource = Math.max(...view.sources.map((row) => row.bookings), 1);
  const share = (part: number) => percent(basis.bookings ? (part / basis.bookings) * 100 : null);

  const pinColumns: Column<OutreachPinRow>[] = [
    { key: 'label', label: `${pinName} code`, value: (row) => row.label,
      render: (row) => (<><span className="ins-primary">{row.label}</span>{row.localities.length ? <span className="ins-secondary">{row.localities.join(', ')}</span> : null}</>) },
    { key: 'district', label: 'District', value: (row) => row.district, render: (row) => row.district ?? '—' },
    { key: 'bookings', label: Many, numeric: true, value: (row) => row.bookings,
      render: (row) => <CellBar value={row.bookings} max={mostPin} display={count(row.bookings)} /> },
    ...(ofDeliveries ? [] : [{ key: 'invoiced', label: 'Invoiced', numeric: true, value: (row: OutreachPinRow) => row.invoiced,
      render: (row: OutreachPinRow) => `${count(row.invoiced)} · ${percent(row.invoicedPercent)}` } satisfies Column<OutreachPinRow>]),
    ...dealers.map((dealer): Column<OutreachPinRow> => ({
      key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.byDealer[dealer] ?? 0, render: (row) => count(row.byDealer[dealer] ?? 0),
    })),
  ];
  const sourceColumns: Column<OutreachSplitRow>[] = [
    { key: 'label', label: 'Enquiry source', value: (row) => row.label,
      render: (row) => (<span className="ins-primary">{row.label}{row.thin ? <span className="ins-tag" title={`Fewer than ${basis.thinBelow} ${many}`}>Few</span> : null}</span>) },
    { key: 'bookings', label: Many, numeric: true, value: (row) => row.bookings,
      render: (row) => <CellBar value={row.bookings} max={mostSource} display={`${count(row.bookings)} · ${percent(row.sharePercent)}`} /> },
    ...(ofDeliveries ? [] : [
      { key: 'invoiced', label: 'Invoiced', numeric: true, value: (row: OutreachSplitRow) => row.invoiced, render: (row: OutreachSplitRow) => count(row.invoiced) },
      { key: 'invoicedPercent', label: 'Share invoiced', numeric: true, value: (row: OutreachSplitRow) => row.invoicedPercent, render: (row: OutreachSplitRow) => percent(row.invoicedPercent) },
      { key: 'cancelled', label: 'Cancelling', numeric: true, value: (row: OutreachSplitRow) => row.cancelled, render: (row: OutreachSplitRow) => count(row.cancelled) },
    ] satisfies Column<OutreachSplitRow>[]),
    ...dealers.map((dealer): Column<OutreachSplitRow> => ({
      key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.byDealer[dealer] ?? 0, render: (row) => count(row.byDealer[dealer] ?? 0),
    })),
  ];
  const donut = (rows: OutreachSplitRow[]) => (said(rows).length ? donutOption(
    said(rows).map((row, index) => ({ name: row.label, value: row.bookings, color: SERIES[index % SERIES.length] })),
    { value: count(matched), label: ofDeliveries ? 'deliveries' : 'bookings' }) : null);
  const none = ofDeliveries ? 'No delivery in this period has its DMS booking matched.' : 'No DMS booking in this period.';

  return (
    <>
      <section className="ins-toolbar" aria-label="What the report shows, and which PIN code places the customer">
        {data.deliveries ? (
          <div className="ins-field ins-pinsource">
            <label>Show</label>
            <Switcher label="Show deliveries or bookings" options={BASES} value={basisKey} onChange={setBasis} />
          </div>
        ) : null}
        {kyc ? (
          <div className="ins-field ins-pinsource">
            <label>Place customers by</label>
            <Switcher label="Place customers by" options={PIN_SOURCES} value={pinSource} onChange={setPinSource} />
          </div>
        ) : null}
        <p className="ins-footnote ins-pinsource__note">
          {ofDeliveries
            ? `The same ${count(basis.bookings)} deliveries the other reports count (the vehicle's VIN on file), by delivery date. `
            : `Every booking in the dealerships' DMS booking dumps, by DMS booking date; ${count(basis.invoiced)} are at the DMS's Invoiced stage, which is not the count of deliveries. `}
          {byKyc && kyc
            ? `By the PIN on the KYC papers of the file: ${count(kyc.placed)} placed.${kyc.noFile ? ` ${count(kyc.noFile)} have no file in Verigence yet.` : ''} ${count(kyc.noPin)} have no KYC PIN read.`
            : `By the customer's mailing PIN in the DMS: ${count(basis.withPin)} carry one${ofDeliveries ? ` (${count(basis.inDms)} deliveries have their own DMS booking matched)` : ''}.`}
        </p>
      </section>

      <Tiles label={ofDeliveries ? 'Deliveries' : 'DMS bookings'} items={ofDeliveries ? [
        { label: 'Deliveries', value: count(basis.bookings),
          detail: basis.firstBooking ? `Delivered ${dayLabel(basis.firstBooking)} to ${dayLabel(basis.lastBooking)}` : 'No delivery in this period' },
        { label: 'Placed by the KYC PIN', value: count(kyc?.placed ?? 0), detail: `${share(kyc?.placed ?? 0)} of deliveries`,
          meter: basis.bookings ? ((kyc?.placed ?? 0) / basis.bookings) * 100 : null },
        { label: 'Placed by the DMS PIN', value: count(basis.withPin), detail: `${share(basis.withPin)} of deliveries · ${count(basis.pins)} PIN codes`,
          meter: basis.bookings ? (basis.withPin / basis.bookings) * 100 : null },
        { label: 'With their DMS booking', value: count(basis.inDms), detail: `${share(basis.inDms)} matched by booking or enquiry number` },
        { label: 'DMS PIN same as KYC PIN', value: percent(basis.kycCompared ? (basis.kycSamePin / basis.kycCompared) * 100 : null),
          detail: `${percent(basis.kycCompared ? (basis.kycSameDistrict / basis.kycCompared) * 100 : null)} in the same district · ${count(basis.kycCompared)} compared` },
        { label: 'Districts reached', value: count(placedRows.length), detail: `By the ${pinName}` },
      ] : [
        { label: 'Bookings in the DMS', value: count(basis.bookings),
          detail: basis.firstBooking ? `Booked ${dayLabel(basis.firstBooking)} to ${dayLabel(basis.lastBooking)}` : 'No booking dump uploaded yet' },
        { label: 'Invoiced in the DMS', value: count(basis.invoiced), detail: `${share(basis.invoiced)} of bookings · ${count(basis.cancelled)} cancelling`,
          meter: basis.bookings ? (basis.invoiced / basis.bookings) * 100 : null },
        { label: 'With a DMS PIN code', value: share(basis.withPin), detail: `${count(basis.pins)} PIN codes in ${count(basis.districts)} districts` },
        { label: 'Files in Verigence', value: count(basis.inVerigence), detail: `${share(basis.inVerigence)} of DMS bookings matched` },
        { label: 'DMS PIN same as KYC PIN', value: percent(basis.kycCompared ? (basis.kycSamePin / basis.kycCompared) * 100 : null),
          detail: `${percent(basis.kycCompared ? (basis.kycSameDistrict / basis.kycCompared) * 100 : null)} in the same district · ${count(basis.kycCompared)} compared` },
        { label: 'DMS dump up to', value: dayLabel(basis.dumpUpTo) || '—', detail: 'The newest booking dump on file' },
      ]} />

      <Suspense fallback={<section className="ins-card"><p className="ins-empty" aria-busy="true">Loading the map…</p></section>}>
        <CustomerMap data={mapData} products={[]} thinBelow={basis.thinBelow} counts={ofDeliveries ? DELIVERY_COUNTS : BOOKING_COUNTS} />
      </Suspense>

      <div className="ins-grid">
        <Section title={`${Many} by district`} description={`By the ${pinName} code, split by dealership.`}>
          <Chart label={`${Many} by district and dealership`} height={barsHeight(districts.length, true)} empty={`No ${ofDeliveries ? 'delivery' : 'DMS booking'} carries a place by this PIN yet.`}
                 option={districts.length ? barOption({
                   horizontal: true, stacked: true, categories: districts.map((row) => row.label ?? 'District not read'),
                   series: dealers.map((dealer, index) => ({ name: dealer, color: SERIES[index % SERIES.length], data: districts.map((row) => row.byDealer[dealer] ?? 0) })),
                 }) : null} />
        </Section>
        <Section title="How the customer came"
                 description={ofDeliveries
                   ? `Enquiry source of the ${count(matched)} deliveries whose own DMS booking is matched, by dealership.`
                   : 'Enquiry source as keyed in the DMS: bookings invoiced, and still open.'}>
          <Chart label={`${Many} by enquiry source`} height={barsHeight(sources.length, true)} empty={none}
                 option={sources.length ? barOption({
                   horizontal: true, stacked: true, labelWidth: 210, categories: sources.map((row) => row.label),
                   series: ofDeliveries
                     ? dealers.map((dealer, index) => ({ name: dealer, color: SERIES[index % SERIES.length], data: sources.map((row) => row.byDealer[dealer] ?? 0) }))
                     : [
                       { name: 'Invoiced', data: sources.map((row) => row.invoiced), color: TONE.good },
                       { name: 'Booked, not invoiced', data: sources.map((row) => Math.max(row.bookings - row.invoiced - row.cancelled, 0)), color: TONE.primary },
                       { name: 'Cancelling', data: sources.map((row) => row.cancelled), color: TONE.quiet },
                     ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="Enquiry type" description="Field, telephone, digital or walk-in.">
          <Chart label={`${Many} by enquiry type`} height={260} empty={none} option={donut(view.enquiryTypes)} />
        </Section>
        <Section title="Purchase type" description="First-time, additional, exchange or scrappage.">
          <Chart label={`${Many} by purchase type`} height={260} empty={none} option={donut(view.purchaseTypes)} />
        </Section>
        <Section title="Fuel" description="As the DMS books it.">
          <Chart label={`${Many} by fuel`} height={260} empty={none} option={donut(view.fuels)} />
        </Section>
      </div>

      <Section title="Enquiry sources"
               description={ofDeliveries ? 'Deliveries by the enquiry source on their own DMS booking.' : 'Share invoiced is of bookings in the dump, not of enquiries.'}>
        <DataTable columns={sourceColumns} rows={view.sources} rowKey={(row) => row.key} sort={{ key: 'bookings', direction: 'desc' }}
                   csvName={`${ofDeliveries ? 'deliveries' : 'dms-bookings'}-by-enquiry-source`} caption={`${Many} by enquiry source`} empty={none}
                   rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <Section title="PIN codes" description={`The busiest ${pinName} codes, with the localities the postal directory lists there.`}>
        <DataTable columns={pinColumns} rows={pinRows} rowKey={(row) => row.key} sort={{ key: 'bookings', direction: 'desc' }} pageSize={10}
                   csvName={`${ofDeliveries ? 'deliveries' : 'dms-bookings'}-by-${byKyc ? 'kyc' : 'dms'}-pin`} caption={`${Many} by ${pinName} code`}
                   empty={`No ${ofDeliveries ? 'delivery' : 'DMS booking'} carries this PIN code yet.`} />
      </Section>

      {/* The notes are the view's own (deliveries or bookings), so the report prints them, not the page. */}
      <Notes notes={view.notes ?? []} />
    </>
  );
}
