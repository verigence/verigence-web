import { useEffect } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import '../styles/insights.css';

import PageHeader from '../components/PageHeader';
import { dateTimeLabel, dayLabel, quickRange, shortOutlet, type QuickRange } from '../features/insights/insightFormat';
import { Notes } from '../features/insights/InsightParts';
import { PRINCIPAL_REPORT_INFO, principalReportFromParam } from '../features/principal/principalCatalog';
import AccessoriesReport from '../features/principal/reports/AccessoriesReport';
import AddonsReport from '../features/principal/reports/AddonsReport';
import BuyersReport from '../features/principal/reports/BuyersReport';
import ConsultantsReport from '../features/principal/reports/ConsultantsReport';
import DeliveriesReport from '../features/principal/reports/DeliveriesReport';
import InsuranceReport from '../features/principal/reports/InsuranceReport';
import MarketReport from '../features/principal/reports/MarketReport';
import OutreachReport from '../features/principal/reports/OutreachReport';
import ProductsReport from '../features/principal/reports/ProductsReport';
import ScopeDiscountReport from '../features/principal/reports/ScopeDiscountReport';
import StockReport from '../features/principal/reports/StockReport';
import { AuditCoreHttpError } from '../services/audit-core/client';
import {
  getPrincipalInsight, PRINCIPAL_REPORTS, type PrincipalByReport, type PrincipalReport,
} from '../services/audit-core/uc03PrincipalInsights';
import { useProjectContextStore } from '../store/projectContextStore';
import { useSessionStore } from '../store/sessionStore';

const QUICK: { key: QuickRange; label: string }[] = [
  { key: 'this-month', label: 'This month' },
  { key: 'last-month', label: 'Last month' },
  { key: 'all', label: 'All dates' },
];
const DATE_WORD = { delivery: 'Delivered', dms: 'Booked (DMS)', outreach: 'Delivered / booked', none: '' } as const;

function Report({ report, data }: { report: PrincipalReport; data: PrincipalByReport[PrincipalReport] }) {
  switch (report) {
    case 'products': return <ProductsReport data={data as PrincipalByReport['products']} />;
    case 'addons': return <AddonsReport data={data as PrincipalByReport['addons']} />;
    case 'insurance': return <InsuranceReport data={data as PrincipalByReport['insurance']} />;
    case 'accessories': return <AccessoriesReport data={data as PrincipalByReport['accessories']} />;
    case 'buyers': return <BuyersReport data={data as PrincipalByReport['buyers']} />;
    case 'discount': return <ScopeDiscountReport data={data as PrincipalByReport['discount']} />;
    case 'consultants': return <ConsultantsReport data={data as PrincipalByReport['consultants']} />;
    case 'stock': return <StockReport data={data as PrincipalByReport['stock']} />;
    case 'outreach': return <OutreachReport data={data as PrincipalByReport['outreach']} />;
    case 'market': return <MarketReport data={data as PrincipalByReport['market']} />;
    default: return <DeliveriesReport data={data as PrincipalByReport['deliveries']} />;
  }
}

/** Dealer principal view (product owner 2026-11-29): a second set of Analytics reports on
 *  confirmed deliveries only -- a Journey with its vehicle's VIN on file -- by delivery date.
 *  The Sales analytics page and its eight reports are left as they are. One report is read
 *  at a time, so a tab costs one request. */
export default function DealerPrincipalPage() {
  const tenantId = useProjectContextStore((state) => state.selectedProject?.tenantId);
  const serviceAudit = useProjectContextStore((state) => state.selectedProject?.auditType === 'SERVICE');
  const accessToken = useSessionStore((state) => state.accessToken);
  const [params, setParams] = useSearchParams();
  const report = principalReportFromParam(params.get('report'));
  const meta = PRINCIPAL_REPORT_INFO[report];
  const filters = {
    dealerId: params.get('dealer') ?? '', outletId: params.get('outlet') ?? '',
    from: params.get('from') ?? '', to: params.get('to') ?? '',
  };

  const query = useQuery({
    queryKey: ['p2-principal-insight', tenantId, report, filters.dealerId, filters.outletId, filters.from, filters.to],
    queryFn: () => getPrincipalInsight(tenantId!, report, filters, accessToken ?? undefined),
    enabled: Boolean(tenantId && accessToken && !serviceAudit),
    staleTime: 60_000,
    placeholderData: keepPreviousData,
    retry: (failures, error) => !(error instanceof AuditCoreHttpError && [401, 403, 404, 422].includes(error.status)) && failures < 1,
  });
  const data = query.data && query.data.report === report ? query.data : undefined;
  const dealers = query.data?.scope.dealers ?? [];
  const outlets = dealers.filter((dealer) => !filters.dealerId || dealer.dealerId === filters.dealerId)
    .flatMap((dealer) => dealer.outlets.map((outlet) => ({ ...outlet, dealer: dealer.dealer })));

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setParams(next, { replace: true });
  };

  // An outlet that is not the reader's (an old link): drop the filter and show their own.
  const outletNotFound = query.error instanceof AuditCoreHttpError && query.error.status === 404 && Boolean(filters.outletId);
  useEffect(() => {
    if (outletNotFound) set({ outlet: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outletNotFound]);

  const reportLink = (key: PrincipalReport) => {
    const next = new URLSearchParams(params);
    if (key === 'deliveries') next.delete('report');
    else next.set('report', key);
    return `/analytics/principal${next.toString() ? `?${next.toString()}` : ''}`;
  };
  const activeQuick = QUICK.find((quick) => {
    const range = quickRange(quick.key);
    return range.from === filters.from && range.to === filters.to;
  })?.key;
  const forbidden = query.error instanceof AuditCoreHttpError && query.error.status === 403;
  const dated = meta.dates !== 'none';
  // Back to the Sales analytics page with the same dealership and outlet (its dates are booking dates).
  const salesParams = new URLSearchParams();
  if (filters.dealerId) salesParams.set('dealer', filters.dealerId);
  if (filters.outletId) salesParams.set('outlet', filters.outletId);
  const salesLink = `/analytics${salesParams.toString() ? `?${salesParams.toString()}` : ''}`;

  return (
    <div className="ins">
      <PageHeader eyebrow="Analytics · Dealer principal view" title={meta.title} description={meta.description} />

      <nav className="ins-tabs" aria-label="Dealer principal reports">
        <Link to={salesLink} className="ins-tabs__jump">← Sales analytics</Link>
        {PRINCIPAL_REPORTS.map((key) => (
          <Link key={key} to={reportLink(key)} replace aria-current={key === report ? 'page' : undefined}
                className={key === report ? 'is-selected' : undefined}>
            {PRINCIPAL_REPORT_INFO[key].label}
          </Link>
        ))}
      </nav>

      {!tenantId ? (
        <div className="ins-notification">Choose a Project to open its reports.</div>
      ) : serviceAudit ? (
        <div className="ins-notification">These reports cover vehicle sales. This Project is a service audit and has none.</div>
      ) : (
        <>
          <section className="ins-toolbar" aria-label="Filters">
            <div className="ins-field">
              <label htmlFor="dp-dealer">Dealership</label>
              <select id="dp-dealer" value={filters.dealerId} onChange={(event) => set({ dealer: event.target.value || null, outlet: null })}>
                <option value="">All dealerships</option>
                {dealers.map((dealer) => <option key={dealer.dealerId} value={dealer.dealerId}>{dealer.dealer}</option>)}
              </select>
            </div>
            <div className="ins-field">
              <label htmlFor="dp-outlet">Outlet</label>
              <select id="dp-outlet" value={filters.outletId} onChange={(event) => set({ outlet: event.target.value || null })}>
                <option value="">All outlets</option>
                {outlets.map((outlet) => (
                  <option key={outlet.outletId} value={outlet.outletId}>
                    {filters.dealerId ? shortOutlet(outlet.outlet, outlet.dealer) : outlet.outlet}
                  </option>
                ))}
              </select>
            </div>
            {dated ? (
              <>
                <div className="ins-field ins-field--date">
                  <label htmlFor="dp-from">{DATE_WORD[meta.dates]} from</label>
                  <input id="dp-from" type="date" value={filters.from} max={filters.to || undefined}
                         onChange={(event) => set({ from: event.target.value || null })} />
                </div>
                <div className="ins-field ins-field--date">
                  <label htmlFor="dp-to">{DATE_WORD[meta.dates]} to</label>
                  <input id="dp-to" type="date" value={filters.to} min={filters.from || undefined}
                         onChange={(event) => set({ to: event.target.value || null })} />
                </div>
                <div className="ins-quick" role="group" aria-label="Quick date range">
                  {QUICK.map((quick) => (
                    <button key={quick.key} type="button" aria-pressed={activeQuick === quick.key}
                            className={activeQuick === quick.key ? 'is-selected' : undefined}
                            onClick={() => { const range = quickRange(quick.key); set({ from: range.from || null, to: range.to || null }); }}>
                      {quick.label}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </section>

          {query.isError && !outletNotFound ? (
            <div className="ins-notification is-error" role="alert">
              {forbidden
                ? 'These reports are for Team Leads, Project Managers and Executives.'
                : <>The report could not be loaded. <button type="button" className="ins-link" onClick={() => void query.refetch()}>Try again</button></>}
            </div>
          ) : null}

          {!data && query.isFetching ? <div className="ins-skeleton" aria-busy="true">Loading the report…</div> : null}

          {data ? (
            <div className={`ins-body${query.isFetching ? ' is-refreshing' : ''}`} aria-busy={query.isFetching}>
              <p className="ins-asof">
                Read from the Journeys as they stand{dateTimeLabel(data.asOfUtc) ? `, ${dateTimeLabel(data.asOfUtc)}` : ''}.
                {meta.dates === 'none' ? ' Every month on record; the date filters do not apply.'
                  : meta.dates === 'outreach' ? ' Deliveries by delivery date, DMS bookings by DMS booking date.'
                  : data.period.first
                    ? ` ${meta.dates === 'dms' ? 'DMS bookings' : 'Deliveries'} from ${dayLabel(data.period.first)} to ${dayLabel(data.period.last)}.`
                    : ` No ${meta.dates === 'dms' ? 'DMS booking' : 'delivery'} matches these filters.`}
                {data.scope.projectWide ? '' : ' Your outlets only.'}
              </p>
              <Report report={report} data={data} />
              {report === 'outreach' ? null : <Notes notes={data.notes} />}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
