import { lazy, Suspense, useState } from 'react';

import { barOption, donutOption, SERIES, TONE } from '../../insights/charts/chartOptions';
import { barsHeight, Chart } from '../../insights/charts/Chart';
import { count, dayLabel, percent } from '../../insights/insightFormat';
import { CellBar, DataTable, Section, Switcher, Tiles, type Column } from '../../insights/InsightParts';
import type { OutreachInsight, OutreachPinRow, OutreachSplitRow } from '../../../services/audit-core/uc03PrincipalInsights';

// The map brings the chart library's map with it: loaded only when this report is opened.
const CustomerMap = lazy(() => import('../../insights/reports/CustomerMap'));

const PIN_SOURCES = [
  { value: 'dms', label: 'DMS PIN' },
  { value: 'kyc', label: 'KYC PIN' },
] as const;
type PinSource = (typeof PIN_SOURCES)[number]['value'];

/** Customer outreach: where the DMS's bookings come from (the DMS PIN code), and how they came. */
export default function OutreachReport({ data }: { data: OutreachInsight }) {
  const basis = data.basis;
  // Product owner 2026-11-30: the map places the same bookings by the DMS PIN or by the KYC PIN.
  const [pinSource, setPinSource] = useState<PinSource>('dms');
  const kyc = data.kycMap;
  const byKyc = pinSource === 'kyc' && kyc != null;
  const mapData = byKyc ? { ...data.map, cells: kyc.cells, localities: kyc.localities, offMap: kyc.offMap } : data.map;
  const dealers = data.dealerNames;
  const districts = data.districts.slice(0, 18);
  const sources = data.sources.slice(0, 17);
  const mostPin = Math.max(...data.pins.map((row) => row.bookings), 1);
  const mostSource = Math.max(...data.sources.map((row) => row.bookings), 1);

  const pinColumns: Column<OutreachPinRow>[] = [
    { key: 'label', label: 'DMS PIN code', value: (row) => row.label,
      render: (row) => (<><span className="ins-primary">{row.label}</span>{row.localities.length ? <span className="ins-secondary">{row.localities.join(', ')}</span> : null}</>) },
    { key: 'district', label: 'District', value: (row) => row.district, render: (row) => row.district ?? '—' },
    { key: 'bookings', label: 'Bookings', numeric: true, value: (row) => row.bookings,
      render: (row) => <CellBar value={row.bookings} max={mostPin} display={count(row.bookings)} /> },
    { key: 'invoiced', label: 'Invoiced', numeric: true, value: (row) => row.invoiced, render: (row) => `${count(row.invoiced)} · ${percent(row.invoicedPercent)}` },
    ...dealers.map((dealer): Column<OutreachPinRow> => ({
      key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.byDealer[dealer] ?? 0, render: (row) => count(row.byDealer[dealer] ?? 0),
    })),
  ];
  const sourceColumns: Column<OutreachSplitRow>[] = [
    { key: 'label', label: 'Enquiry source', value: (row) => row.label,
      render: (row) => (<span className="ins-primary">{row.label}{row.thin ? <span className="ins-tag" title={`Fewer than ${basis.thinBelow} bookings`}>Few</span> : null}</span>) },
    { key: 'bookings', label: 'Bookings', numeric: true, value: (row) => row.bookings,
      render: (row) => <CellBar value={row.bookings} max={mostSource} display={`${count(row.bookings)} · ${percent(row.sharePercent)}`} /> },
    { key: 'invoiced', label: 'Invoiced', numeric: true, value: (row) => row.invoiced, render: (row) => count(row.invoiced) },
    { key: 'invoicedPercent', label: 'Share invoiced', numeric: true, value: (row) => row.invoicedPercent, render: (row) => percent(row.invoicedPercent) },
    { key: 'cancelled', label: 'Cancelling', numeric: true, value: (row) => row.cancelled, render: (row) => count(row.cancelled) },
    ...dealers.map((dealer): Column<OutreachSplitRow> => ({
      key: `dealer-${dealer}`, label: dealer, numeric: true, value: (row) => row.byDealer[dealer] ?? 0, render: (row) => count(row.byDealer[dealer] ?? 0),
    })),
  ];
  const donut = (rows: OutreachSplitRow[], label: string) => (rows.length ? donutOption(
    rows.map((row, index) => ({ name: row.label, value: row.bookings, color: SERIES[index % SERIES.length] })),
    { value: count(basis.bookings), label }) : null);

  return (
    <>
      <Tiles label="DMS bookings" items={[
        { label: 'Bookings in the DMS', value: count(basis.bookings),
          detail: basis.firstBooking ? `Booked ${dayLabel(basis.firstBooking)} to ${dayLabel(basis.lastBooking)}` : 'No booking dump uploaded yet' },
        { label: 'Invoiced', value: count(basis.invoiced), detail: `${percent(basis.bookings ? (basis.invoiced / basis.bookings) * 100 : null)} of bookings · ${count(basis.cancelled)} cancelling`,
          meter: basis.bookings ? (basis.invoiced / basis.bookings) * 100 : null },
        { label: 'With a DMS PIN code', value: percent(basis.bookings ? (basis.withPin / basis.bookings) * 100 : null),
          detail: `${count(basis.pins)} PIN codes in ${count(basis.districts)} districts` },
        { label: 'Files in Verigence', value: count(basis.inVerigence), detail: `${percent(basis.bookings ? (basis.inVerigence / basis.bookings) * 100 : null)} of DMS bookings matched` },
        { label: 'DMS PIN same as KYC PIN', value: percent(basis.kycCompared ? (basis.kycSamePin / basis.kycCompared) * 100 : null),
          detail: `${percent(basis.kycCompared ? (basis.kycSameDistrict / basis.kycCompared) * 100 : null)} in the same district · ${count(basis.kycCompared)} compared` },
        { label: 'DMS dump up to', value: dayLabel(basis.dumpUpTo) || '—', detail: 'The newest booking dump on file' },
      ]} />

      {kyc ? (
        <section className="ins-toolbar" aria-label="Which PIN code places the customer on the map">
          <div className="ins-field ins-pinsource">
            <label>Place customers on the map by</label>
            <Switcher label="Place customers on the map by" options={PIN_SOURCES} value={pinSource} onChange={setPinSource} />
          </div>
          <p className="ins-footnote ins-pinsource__note">
            {byKyc
              ? `The PIN on the KYC papers of the booking's Verigence file: ${count(kyc.placed)} of ${count(basis.bookings)} DMS bookings placed. ${count(kyc.noFile)} have no file in Verigence yet and ${count(kyc.noPin)} have no KYC PIN read.`
              : `The customer's mailing PIN as keyed in the DMS: ${count(basis.withPin)} of ${count(basis.bookings)} DMS bookings carry one.`}
          </p>
        </section>
      ) : null}

      <Suspense fallback={<section className="ins-card"><p className="ins-empty" aria-busy="true">Loading the map…</p></section>}>
        <CustomerMap data={mapData} products={[]} thinBelow={basis.thinBelow} />
      </Suspense>

      <div className="ins-grid">
        <Section title="Bookings by district" description="By the DMS PIN code, split by dealership.">
          <Chart label="DMS bookings by district and dealership" height={barsHeight(districts.length, true)} empty="No DMS booking carries a place yet."
                 option={districts.length ? barOption({
                   horizontal: true, stacked: true, categories: districts.map((row) => row.label ?? 'District not read'),
                   series: dealers.map((dealer, index) => ({ name: dealer, color: SERIES[index % SERIES.length], data: districts.map((row) => row.byDealer[dealer] ?? 0) })),
                 }) : null} />
        </Section>
        <Section title="How the customer came" description="Enquiry source as keyed in the DMS: bookings invoiced, and still open.">
          <Chart label="DMS bookings by enquiry source" height={barsHeight(sources.length, true)} empty="No DMS booking in this period."
                 option={sources.length ? barOption({
                   horizontal: true, stacked: true, labelWidth: 210, categories: sources.map((row) => row.label),
                   series: [
                     { name: 'Invoiced', data: sources.map((row) => row.invoiced), color: TONE.good },
                     { name: 'Booked, not invoiced', data: sources.map((row) => Math.max(row.bookings - row.invoiced - row.cancelled, 0)), color: TONE.primary },
                     { name: 'Cancelling', data: sources.map((row) => row.cancelled), color: TONE.quiet },
                   ],
                 }) : null} />
        </Section>
      </div>

      <div className="ins-grid">
        <Section title="Enquiry type" description="Field, telephone, digital or walk-in.">
          <Chart label="DMS bookings by enquiry type" height={260} empty="No DMS booking in this period." option={donut(data.enquiryTypes, 'bookings')} />
        </Section>
        <Section title="Purchase type" description="First-time, additional, exchange or scrappage.">
          <Chart label="DMS bookings by purchase type" height={260} empty="No DMS booking in this period." option={donut(data.purchaseTypes, 'bookings')} />
        </Section>
        <Section title="Fuel" description="As the DMS books it.">
          <Chart label="DMS bookings by fuel" height={260} empty="No DMS booking in this period." option={donut(data.fuels, 'bookings')} />
        </Section>
      </div>

      <Section title="Enquiry sources" description="Share invoiced is of bookings in the dump, not of enquiries.">
        <DataTable columns={sourceColumns} rows={data.sources} rowKey={(row) => row.key} sort={{ key: 'bookings', direction: 'desc' }}
                   csvName="dms-bookings-by-enquiry-source" caption="DMS bookings by enquiry source" empty="No DMS booking in this period."
                   rowClass={(row) => (row.thin ? 'is-thin' : undefined)} />
      </Section>

      <Section title="PIN codes" description="The busiest DMS PIN codes, with the localities the postal directory lists there.">
        <DataTable columns={pinColumns} rows={data.pins} rowKey={(row) => row.key} sort={{ key: 'bookings', direction: 'desc' }} pageSize={10}
                   csvName="dms-bookings-by-pin" caption="DMS bookings by PIN code" empty="No DMS booking carries a PIN code yet." />
      </Section>
    </>
  );
}
