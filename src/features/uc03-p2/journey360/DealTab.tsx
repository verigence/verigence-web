import { Fragment, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Link } from 'react-router-dom';

import {
  raiseP2ManagementReferralTask, setP2InsuranceSource, setP2ManagementReferral,
  type Money, type P2Deal, type P2DealCategory, type P2DealInsurance, type P2DealScrappage, type P2DealOpted, type P2DealRow, type P2DiscountRow,
} from '../../../services/audit-core/uc03P2';
import { useProjectContextStore } from '../../../store/projectContextStore';
import { humanizeKey } from '../workspace/p2Format';
import { PricingPanel, useRefreshDeal } from './DealControls';
import { balanceText, figuresNotReadLines, FLAG_LABELS, fromInvoice, money, recordField, signedMoney, statementNotReadText, varianceTone, VERDICT_LABELS, verdictNote } from './j360Format';
import { insuranceDecidedByDocuments, insuranceDecidedText, insurancePremiumText } from './insuranceSource';

/** What the customer opted for on this line, as a small switch: on is
 * taken, read from the invoice once the deal has one, else the booking. */
function Opted({ opted }: { opted?: P2DealOpted | null }) {
  if (!opted) return null;  // a mandatory line: nothing to opt
  const label = opted.source === 'insurance' ? (opted.taken ? 'Inhouse' : 'Self')
    : opted.source === 'tl' ? (opted.taken ? 'Approved' : 'Not approved')
      : opted.taken ? 'Taken' : 'Opted out';
  const text = opted.source === 'insurance' ? `Insurance ${label.toLowerCase()}`
    : opted.source === 'tl' ? `${label} by the Team Lead`
      // 'billed': a billing document (the NDC, cost sheet, a bill) says; the booking docket never does (2026-11-03).
      : `${label}${opted.source ? ` per ${opted.source === 'invoice' ? 'invoice' : opted.source === 'billed' ? 'billing document' : 'booking form'}` : ''}`;
  return (
    <span className="j360-opted" title={text}>
      <span className={`j360-switch j360-switch--small${opted.taken ? ' is-on' : ''}`} role="img" aria-label={text} />
      <small>{label}</small>
    </span>
  );
}

/** What the documents decided, with their reason in full: nothing to choose
 * (product owner 2026-11-29: the documents decide before the PC). A PC's
 * confirmation they contradict is named in the reason as set aside. */
function InsuranceDecided({ insurance }: { insurance: P2DealInsurance }) {
  return (
    <span className="j360-insurance-source j360-insurance-source--decided">
      <small>{insurancePremiumText(insurance)}{insuranceDecidedText(insurance)}</small>
      {insurance.basis ? <small className="j360-insurance-source__basis">{insurance.basis}</small> : null}
    </span>
  );
}

/** Inhouse (through the dealership; the premium is part of the deal) or
 * Self (the customer arranged it; the premium is not). The documents decide
 * first; where they do not, Inhouse until the PC says otherwise, and Self
 * needs a word on how they know. */
function InsuranceSource(props: {
  insurance: P2DealInsurance; tenantId: string; journeyId: string; accessToken?: string;
}) {
  return insuranceDecidedByDocuments(props.insurance)
    ? <InsuranceDecided insurance={props.insurance} />
    : <InsuranceChoice {...props} />;
}

function InsuranceChoice({ insurance, tenantId, journeyId, accessToken }: {
  insurance: P2DealInsurance; tenantId: string; journeyId: string; accessToken?: string;
}) {
  const refresh = useRefreshDeal(tenantId, journeyId);
  const [choice, setChoice] = useState<P2DealInsurance['source']>(insurance.source);
  const [reason, setReason] = useState('');
  const save = useMutation({
    mutationFn: (command: { source: P2DealInsurance['source']; reason?: string }) =>
      setP2InsuranceSource(tenantId, journeyId, command, accessToken),
    onSuccess: () => { setReason(''); refresh(); },
  });
  const pending = choice === 'SELF' && insurance.source !== 'SELF';
  return (
    <span className="j360-insurance-source" onClick={(event) => event.stopPropagation()}>
      <label>
        <span className="p2w-visually-hidden">Insurance</span>
        <select value={choice} disabled={save.isPending}
          onChange={(event) => {
            const source = event.target.value as P2DealInsurance['source'];
            setChoice(source);
            if (source === 'INHOUSE' && insurance.source !== 'INHOUSE') save.mutate({ source });
          }}>
          <option value="INHOUSE">Inhouse</option>
          <option value="SELF">Self</option>
        </select>
      </label>
      {pending ? (
        <>
          <input type="text" value={reason} placeholder="How do you know? (required)" maxLength={200}
            onChange={(event) => setReason(event.target.value)} />
          <button type="button" className="p2w-button p2w-button--secondary" disabled={reason.trim().length < 5 || save.isPending}
            onClick={() => save.mutate({ source: 'SELF', reason: reason.trim() })}>{save.isPending ? 'Saving…' : 'Confirm Self'}</button>
        </>
      ) : (
        <small title={insurance.basis ?? undefined}>
          {insurancePremiumText(insurance)}
          {insuranceDecidedText(insurance)}</small>
      )}
      {save.isError ? <small className="j360-insurance-source__error">{save.error instanceof Error ? save.error.message : 'Could not save.'}</small> : null}
    </span>
  );
}

function Flags({ flags }: { flags: string[] }) {
  if (!flags.length) return null;
  return (
    <span className="j360-flags">
      {flags.map((flag) => <span key={flag} className="p2w-chip p2w-chip--warning">{FLAG_LABELS[flag] ?? humanizeKey(flag)}</span>)}
    </span>
  );
}

function Sources({ row, journeyId }: { row: { sources: P2DealRow['sources'] }; journeyId: string }) {
  if (!row.sources.length) return <p className="p2w-muted">No document reported this value; the standard comes from the price masters.</p>;
  return (
    <ul className="j360-sources">
      {row.sources.map((source, index) => (
        <li key={`${source.documentType}-${index}`}>
          {source.documentId ? (
            <Link className="p2w-link" to={`/p2/journeys/${journeyId}/documents/${source.documentId}`}>{source.document}</Link>
          ) : <span>{source.document}</span>}
          <strong>{money(source.amount)}</strong>
        </li>
      ))}
    </ul>
  );
}

const CHARGE_COLUMNS = [
  ['standard', 'Standard'], ['booking', 'Booking offer'], ['billed', 'Billed'], ['ledger', 'Ledger'],
] as const;

/** A category's charges side by side; used inside the add-on and
 * registration cards, where one category is the whole story. */
export function ChargeTable({ category, journeyId, compact = false }: { category: P2DealCategory; journeyId: string; compact?: boolean }) {
  const [open, setOpen] = useState<string>();
  return (
    <div className="j360-table-wrap">
      <table className="j360-table">
        {compact ? null : <caption>{category.label}</caption>}
        <thead>
          <tr>
            <th scope="col">Component</th>
            {CHARGE_COLUMNS.map(([key, label]) => <th key={key} scope="col" className="is-num">{label}</th>)}
            <th scope="col" className="is-num">Variance</th>
          </tr>
        </thead>
        <tbody>
          {category.components.map((row) => (
            <Fragment key={row.key}>
              <tr className={row.flags.length ? 'is-flagged' : ''}>
                <th scope="row">
                  <button type="button" className="j360-rowbtn" aria-expanded={open === row.key}
                    onClick={() => setOpen(open === row.key ? undefined : row.key)}>
                    <span>{row.label}</span>
                    <Flags flags={row.flags} />
                  </button>
                </th>
                {CHARGE_COLUMNS.map(([key, label]) => (
                  <td key={key} className={`is-num${row[key] === null ? ' is-blank' : ''}`} data-label={label}>{money(row[key])}</td>
                ))}
                <td className={`is-num j360-variance ${varianceTone(row.variance)}${signedMoney(row.variance) === '—' ? ' is-blank' : ''}`} data-label="Variance">{signedMoney(row.variance)}</td>
              </tr>
              {open === row.key ? (
                <tr className="j360-detail"><td colSpan={6}><Sources row={row} journeyId={journeyId} /></td></tr>
              ) : null}
            </Fragment>
          ))}
        </tbody>
        {category.components.length > 1 ? (
          <tfoot>
            <tr>
              <th scope="row">Subtotal</th>
              {CHARGE_COLUMNS.map(([key, label]) => (
                <td key={key} className={`is-num${category.totals[key] === null ? ' is-blank' : ''}`} data-label={label}>{money(category.totals[key])}</td>
              ))}
              <td />
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

export function DiscountTable({ rows, journeyId, caption = 'Discounts and scheme benefits' }: { rows: P2DiscountRow[]; journeyId: string; caption?: string }) {
  const [open, setOpen] = useState<string>();
  if (!rows.length) return null;
  return (
    <div className="j360-table-wrap">
      <table className="j360-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Discount</th>
            <th scope="col" className="is-num">Entitled</th>
            <th scope="col" className="is-num">Booking offer</th>
            <th scope="col" className="is-num">Billed</th>
            <th scope="col" className="is-num">Variance</th>
            <th scope="col">Eligibility</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <Fragment key={row.key}>
              <tr className={row.flags.length ? 'is-flagged' : ''}>
                <th scope="row">
                  <button type="button" className="j360-rowbtn" aria-expanded={open === row.key}
                    onClick={() => setOpen(open === row.key ? undefined : row.key)}>
                    <span>{row.label}</span>
                    {row.scheme?.name ? <small className="p2w-muted">{row.scheme.name}{row.scheme.version ? ` · v${row.scheme.version}` : ''}</small> : null}
                    <Flags flags={row.flags} />
                  </button>
                </th>
                <td className={`is-num${row.entitled === null ? ' is-blank' : ''}`} data-label="Entitled">{money(row.entitled)}</td>
                <td className={`is-num${row.booking === null ? ' is-blank' : ''}`} data-label="Booking offer">{money(row.booking)}</td>
                <td className={`is-num${(row.billed ?? row.effective) === null ? ' is-blank' : ''}`} data-label="Billed">{money(row.billed ?? row.effective)}</td>
                <td className={`is-num j360-variance ${varianceTone(row.variance, 'discount')}${signedMoney(row.variance) === '—' ? ' is-blank' : ''}`} data-label="Variance">{signedMoney(row.variance)}</td>
                <td data-label="Eligibility"><Eligibility row={row} /></td>
              </tr>
              {open === row.key ? (
                <tr className="j360-detail">
                  <td colSpan={6}>
                    <SchemeNote row={row} />
                    <Sources row={row} journeyId={journeyId} />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Eligibility({ row }: { row: P2DiscountRow }) {
  return (
    <>
      {row.eligibility ? <span className={`p2w-chip p2w-chip--${row.eligibility === 'ELIGIBLE' ? 'success' : 'warning'}`}>{humanizeKey(row.eligibility)}</span> : <span className="p2w-muted">—</span>}
      {row.proof ? (
        <span className={`j360-proof ${row.proof.onFile ? 'is-ok' : 'is-missing'}`}>
          {row.proof.onFile ? `${row.proof.document} on file` : `Needs ${row.proof.document}`}
        </span>
      ) : null}
    </>
  );
}

function SchemeNote({ row }: { row: P2DiscountRow }) {
  if (!row.scheme) return <p className="p2w-muted">No published scheme entitles this discount for the SKU and date.</p>;
  return (
    <p className="p2w-muted">
      Scheme {row.scheme.code}{row.scheme.category ? ` (${humanizeKey(row.scheme.category)})` : ''}
      {row.scheme.validFrom ? `, valid ${row.scheme.validFrom}${row.scheme.validTo ? ` to ${row.scheme.validTo}` : ''}` : ''}
      {row.scheme.combinability ? `, ${humanizeKey(row.scheme.combinability)}` : ''}.
    </p>
  );
}

// ── the price sheet ─────────────────────────────────────────────────────────
function num(value: Money | number | undefined): number | null {
  if (value === null || value === undefined || value === '') return null;
  const amount = Number(value);
  return Number.isFinite(amount) ? amount : null;
}

/** Where the offer stands against the standard, as a slider: the track runs
 * to the standard (the dark tick), the fill is what the customer is offered
 * (the invoice where one exists, else the booking), and a hollow marker
 * shows the booking when the invoice moved away from it. For a discount the
 * standard is the entitlement and a fill past the tick is an over-grant. */
function OfferBar({ standard, booking, billed, kind = 'charge', large = false }: {
  standard: Money; booking: Money; billed: Money; kind?: 'charge' | 'discount'; large?: boolean;
}) {
  const std = num(standard);
  const bk = num(booking);
  const bl = num(billed);
  const offered = bl ?? bk;
  if (std === null && offered === null) return <span className="p2w-muted">—</span>;
  const scale = Math.max(std ?? 0, offered ?? 0, bk ?? 0, 1);
  const pct = (value: number | null) => (value === null ? null : Math.max(0, Math.min(100, (value / scale) * 100)));
  const fill = pct(offered);
  const tick = pct(std);
  const bkPos = bl !== null && bk !== null && bk !== bl ? pct(bk) : null;
  const tone = std !== null && offered !== null ? varianceTone(offered - std, kind) : '';
  const ratio = std && offered !== null ? Math.round((offered / std) * 100) : null;
  const text = std === null ? `Offered ${money(offered)}, no ${kind === 'discount' ? 'entitlement' : 'standard'}`
    : offered === null ? (kind === 'discount' ? 'Not given' : 'Not priced yet')
      : ratio === 100 ? (kind === 'discount' ? 'As entitled' : 'At standard')
        : `${ratio}% of ${kind === 'discount' ? 'entitlement' : 'standard'}`;
  return (
    <div className={`j360-offer${large ? ' j360-offer--large' : ''} ${tone}`} role="img" aria-label={text}>
      <span className="j360-offer__track">
        {fill !== null ? <span className="j360-offer__fill" style={{ width: `${fill}%` }} /> : null}
        {tick !== null ? <i className="j360-offer__std" style={{ left: `${tick}%` }} title={`${kind === 'discount' ? 'Entitled' : 'Standard'} ${money(standard)}`} /> : null}
        {bkPos !== null ? <i className="j360-offer__bk" style={{ left: `${bkPos}%` }} title={`Booking ${money(booking)}`} /> : null}
      </span>
      <small>{text}</small>
    </div>
  );
}

function BilledFigure({ row }: { row: P2DealRow | P2DiscountRow }) {
  if (!fromInvoice(row)) return <>{money(row.billed)}</>;
  const counted = row.current !== null && row.current !== undefined;
  return (
    <span title={counted ? 'From the Tally / DMS invoice' : 'From the Tally / DMS invoice: shown, not counted'}>
      {money(row.billed)}<sup className="j360-star" aria-label="from the invoice">*</sup>
    </span>
  );
}

const SHEET_COLUMNS = 6;

function ComponentRow({ row, journeyId, open, onToggle, excludedNote }: {
  row: P2DealRow; journeyId: string; open: boolean; onToggle: () => void; excludedNote?: string;
}) {
  return (
    <Fragment>
      <tr className={`${row.flags.length ? 'is-flagged' : ''}${row.excluded ? ' is-excluded' : ''}${row.partOf ? ' is-part' : ''}`}>
        <th scope="row">
          <button type="button" className="j360-rowbtn" aria-expanded={open} onClick={onToggle}>
            <span>{row.label}</span>
            {row.excluded ? <small className="p2w-muted">{excludedNote ?? 'Self insurance, not in the deal'}</small> : null}
            {row.partOf ? <small className="p2w-muted">Included in the line above</small> : null}
            {row.addOn ? <small className="p2w-muted">Accessories add-on {money(row.addOn)}: posted in the customer ledger beyond the NDC / cost sheet, added to the amount to be received</small> : null}
            {row.notTaken && !row.addOn ? <small className="p2w-muted">{row.invoiced ? 'Invoiced, but not charged on the NDC / cost sheet: not in the standard' : 'Not taken: price master shown for reference, not in the standard'}</small> : null}
            {row.statementOnly ? <small className="p2w-muted">On the NDC / cost sheet only, not on an invoice</small> : null}
            {row.ndcNote ? <small className="p2w-muted">{row.ndcNote}</small> : null}
            {row.scrappageConcession ? (
              <small className="p2w-muted">
                {`Price master ${money(row.scrappageConcession.masterStandard)} less the scrappage concession ${money(row.scrappageConcession.concession)} (${row.scrappageConcession.source})`}
              </small>
            ) : null}
            <Flags flags={row.flags} />
          </button>
        </th>
        <td className={`is-num${row.standard === null ? ' is-blank' : ''}`} data-label="Price master">{money(row.standard)}</td>
        <td data-label="Opted" className="j360-opted-cell"><Opted opted={row.opted} /></td>
        <td className={`is-num${row.booking === null ? ' is-blank' : ''}`} data-label="Booking">{money(row.booking)}</td>
        <td className={`is-num is-truth${row.billed === null ? ' is-blank' : ''}`} data-label="Invoice"><BilledFigure row={row} /></td>
        <td className={`is-num j360-variance ${varianceTone(row.variance)}${signedMoney(row.variance) === '—' ? ' is-blank' : ''}`} data-label="Variance">{signedMoney(row.variance)}</td>
      </tr>
      {open ? (
        <tr className="j360-detail">
          <td colSpan={SHEET_COLUMNS}>
            {row.ledger !== null || row.quote ? (
              <p className="p2w-muted">
                {row.ledger !== null ? `Customer ledger ${money(row.ledger)}` : ''}
                {row.ledger !== null && row.quote ? ' · ' : ''}
                {row.quote ? `Cost sheet ${money(row.quote)}` : ''}
              </p>
            ) : null}
            {row.invoiced ? (
              <p className="p2w-muted">
                {row.billed === null || row.billed === undefined
                  ? `Not charged on the NDC / cost sheet · invoiced ${money(row.invoiced)} (the invoices tally the payments, they do not price the deal)`
                  : `Charged on the NDC ${money(row.billed)} · invoiced ${money(row.invoiced)}`}
                {row.freeByInvoice ? ` · ${money(row.freeByInvoice)} given free` : ''}
              </p>
            ) : null}
            {row.awaiting ? <p className="p2w-muted">{`Awaiting the ${row.awaiting}`}</p> : null}
            <Sources row={row} journeyId={journeyId} />
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

/** Scrappage on the deal (product owner 2026-11-17: "he has scrappage
 * documents, but it never shows in Deal"): the Certificates of Deposit on file,
 * the rebate the RTO challan prints, the concession taken off the RTO standard
 * and the scrappage benefits given; a missing certificate is said so. */
function ScrappageCard({ scrappage, journeyId }: { scrappage: P2DealScrappage; journeyId: string }) {
  const { concession } = scrappage;
  return (
    <section className="j360-card" aria-label="Scrappage">
      <div className="j360-card__head">
        <h3 className="j360-h3">Scrappage</h3>
        {scrappage.codMissing ? (
          <span className="p2w-chip p2w-chip--warning">Certificate of Deposit missing: asked from the PC</span>
        ) : null}
      </div>
      <dl className="j360-facts">
        <div>
          <dt>RTO challan rebate</dt>
          <dd>{scrappage.challanRebate ? `${money(scrappage.challanRebate)}${scrappage.challanTax ? ` on MV tax ${money(scrappage.challanTax)}` : ''}` : 'None printed'}</dd>
        </div>
        <div>
          <dt>Concession in the RTO standard</dt>
          <dd>{concession ? `${money(concession.concession)}: ${money(concession.masterStandard)} → ${money(concession.standard)}` : 'Not applied'}</dd>
        </div>
        <div>
          <dt>Scrappage benefits given</dt>
          <dd>{scrappage.benefits.length ? scrappage.benefits.map((b) => `${b.label ?? humanizeKey(b.key)} ${money(b.amount)}`).join(' · ') : 'None on the NDC'}</dd>
        </div>
      </dl>
      {scrappage.certificates.length ? (
        <ul className="j360-invoices">
          {scrappage.certificates.map((cod) => (
            <li key={cod.documentId}>
              <Link className="p2w-link" to={`/p2/journeys/${journeyId}/documents/${cod.documentId}`}>
                {cod.certificateNumber ? `Certificate of Deposit ${cod.certificateNumber}` : 'Certificate of Deposit'}
              </Link>
              <span className="p2w-muted">{[cod.variant, cod.holder && `holder ${cod.holder}`,
                cod.oldVehicleRegistration && `old vehicle ${cod.oldVehicleRegistration}${cod.oldVehicle ? ` (${cod.oldVehicle})` : ''}`,
                cod.issuedOn && `issued ${cod.issuedOn}`].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      ) : <p className="p2w-muted">No Certificate of Deposit on file.</p>}
    </section>
  );
}

/** The Management Referral (MR) discount: opted out until a Team Lead
 * raises the Enable MR task and completes it with the approved amount and
 * a reason (decision 2026-09-30; the TL's process follows). The TL can
 * opt the journey out again here. Nobody else can change it. */
function ManagementReferral({ row, tenantId, journeyId, accessToken }: { row: P2DiscountRow; tenantId: string; journeyId: string; accessToken?: string }) {
  const role = useProjectContextStore((s) => s.selectedProject?.operatingRole);
  const refresh = useRefreshDeal(tenantId, journeyId);
  const current = row.management;
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const raise = useMutation({
    mutationFn: (command: { amount: string; reason: string }) => raiseP2ManagementReferralTask(tenantId, journeyId, command, accessToken),
    onSuccess: () => { setAmount(''); setReason(''); refresh(); },
  });
  const optOut = useMutation({
    mutationFn: (command: { opted: false; reason: string }) => setP2ManagementReferral(tenantId, journeyId, command, accessToken),
    onSuccess: () => { setReason(''); refresh(); },
  });
  const supervisor = role === 'TL' || role === 'PM';
  const note = current?.opted
    ? `Approved ${money(current.amount)} by ${current.setByRole ?? 'TL'}${current.reason ? `: ${current.reason}` : ''}`
    : current?.task ? `Enable MR task open (proposed ${current.task.proposedAmount ? money(current.task.proposedAmount) : '—'}); it enables MR once the Team Lead completes it.`
      : current?.setAt ? `Opted out by ${current.setByRole ?? 'TL'}${current.reason ? `: ${current.reason}` : ''}`
        : 'Opted out by default; no document carries it. A Team Lead raises the Enable MR task for a special case.';
  const error = raise.error ?? optOut.error;
  return (
    <div className="j360-mr">
      <p className="p2w-muted">{note}</p>
      {current?.task ? <Link className="p2w-link" to="/p2/tasks">Open the task queue</Link> : null}
      {supervisor && !current?.opted && !current?.task ? (
        <div className="j360-mr__form">
          <label>Proposed amount<input type="number" min={1} step="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="₹" /></label>
          <label>Reason<input type="text" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why this referral (required)" /></label>
          <button type="button" className="p2w-button p2w-button--secondary"
            disabled={raise.isPending || reason.trim().length < 5 || !(Number(amount) > 0)}
            onClick={() => raise.mutate({ amount: String(Number(amount)), reason: reason.trim() })}>
            {raise.isPending ? 'Raising…' : 'Raise Enable MR task'}
          </button>
        </div>
      ) : null}
      {supervisor && current?.opted ? (
        <div className="j360-mr__form">
          <label>Reason<input type="text" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why MR is withdrawn (required)" /></label>
          <button type="button" className="p2w-button p2w-button--ghost" disabled={optOut.isPending || reason.trim().length < 5}
            onClick={() => optOut.mutate({ opted: false, reason: reason.trim() })}>{optOut.isPending ? 'Saving…' : 'Opt out'}</button>
        </div>
      ) : null}
      {error ? <small className="j360-insurance-source__error">{error instanceof Error ? error.message : 'Could not save.'}</small> : null}
    </div>
  );
}

function DiscountRow({ row, journeyId, tenantId, accessToken, open, onToggle }: {
  row: P2DiscountRow; journeyId: string; tenantId: string; accessToken?: string; open: boolean; onToggle: () => void;
}) {
  return (
    <Fragment>
      <tr className={row.flags.length ? 'is-flagged' : ''}>
        <th scope="row">
          <button type="button" className="j360-rowbtn" aria-expanded={open} onClick={onToggle}>
            <span>{row.label}</span>
            {row.scheme?.name ? <small className="p2w-muted">{row.scheme.name}{row.scheme.version ? ` · v${row.scheme.version}` : ''}</small> : null}
            {row.ledgerPosted ? <small className="p2w-muted">{`Posted in the customer ledger ${money(row.ledgerPosted)}: off the amount to be received`}</small> : null}
            {row.ndcNote ? <small className="p2w-muted">{row.ndcNote}</small> : null}
            {verdictNote(row.verdict) ? <small className="p2w-muted">{verdictNote(row.verdict)}</small> : null}
            <Flags flags={row.flags} />
            {row.verdict && VERDICT_LABELS[row.verdict.status] ? (
              <span className="j360-flags"><span className="p2w-chip p2w-chip--neutral">{VERDICT_LABELS[row.verdict.status]}</span></span>
            ) : null}
          </button>
        </th>
        <td className={`is-num${row.entitled === null ? ' is-blank' : ''}`} data-label="Entitled">{money(row.entitled)}</td>
        <td data-label="Opted" className="j360-opted-cell"><Opted opted={row.opted} /></td>
        <td className={`is-num${row.booking === null ? ' is-blank' : ''}`} data-label="Booking">{money(row.booking)}</td>
        <td className={`is-num is-truth${row.billed === null ? ' is-blank' : ''}`} data-label="Invoice"><BilledFigure row={row} /></td>
        <td className={`is-num j360-variance ${varianceTone(row.variance, 'discount')}${signedMoney(row.variance) === '—' ? ' is-blank' : ''}`} data-label="Variance">{signedMoney(row.variance)}</td>
      </tr>
      {open ? (
        <tr className="j360-detail">
          <td colSpan={SHEET_COLUMNS}>
            {row.key === 'MANAGEMENT_REFERRAL' ? <ManagementReferral row={row} tenantId={tenantId} journeyId={journeyId} accessToken={accessToken} /> : (
              <>
                <p><Eligibility row={row} /></p>
                <SchemeNote row={row} />
              </>
            )}
            {row.sameAs ? (
              <p className="p2w-muted">{`Same benefit as ${row.sameAs.label}: counted there, checked here.`}</p>
            ) : null}
            {row.paidByCreditNotes?.length ? (
              <p className="p2w-muted">
                {'Paid by credit note '}
                {row.paidByCreditNotes.map((note, index) => (
                  <Fragment key={note.documentId}>
                    {index ? ', ' : ''}
                    <Link className="p2w-link" to={`/p2/journeys/${journeyId}/documents/${note.documentId}`}>
                      {note.number ? String(note.number) : 'credit note'}
                    </Link>
                    {` (${money(note.amount)})`}
                  </Fragment>
                ))}
              </p>
            ) : null}
            <Sources row={row} journeyId={journeyId} />
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

function netOf(gross: Money, discounts: Money): Money {
  const g = num(gross);
  if (g === null) return null;
  return String(g - (num(discounts) ?? 0));
}

/** The deal as one price sheet: what the price master says each component
 * and discount should be, what the booking form offered (temporary), what
 * the invoices bill (the source of truth, retail and tax invoices
 * consolidated), and a slider per line showing where the offer landed. */
export default function DealTab({ deal, journeyId, tenantId, accessToken }: {
  deal: P2Deal; journeyId: string; tenantId: string; accessToken?: string;
}) {
  const { summary } = deal;
  // Credit notes have their own card and are never in the sheet's figures (2026-10-31).
  const billingInvoices = (deal.invoices ?? []).filter((invoice) => invoice.documentType !== 'credit_note');
  const [open, setOpen] = useState<string>();
  const toggle = (key: string) => setOpen(open === key ? undefined : key);
  const pricing = <PricingPanel tenantId={tenantId} journeyId={journeyId} accessToken={accessToken} />;
  if (!deal.categories.length && !deal.discounts.length) {
    return (
      <div className="j360-stack">
        {pricing}
        <div className="p2w-empty">
          No prices yet. The standard prices come from the price master once the vehicle model is identified: pick the model above if it is not.
        </div>
      </div>
    );
  }
  const netBilled = netOf(summary.gross.billed, summary.discounts.billed);
  const variance = summary.variance.currentVsStandard;
  const invoiced = summary.invoicedComponents;
  // Mahindra Orissa reads the Deal from the NDC (account statement), or the
  // cost sheet when no NDC is on file -- not from the invoice.
  const billedLabel = summary.billedSource === 'ACCOUNT_STATEMENT' ? 'NDC / Cost sheet' : 'Invoice';
  const invoiceOnly = summary.invoiceIsSourceOfTruth === true;
  const partly = !invoiceOnly && invoiced > 0 && invoiced < summary.components;
  const due = num(summary.balanceDue);
  const entitledTotal = num(summary.discounts.standard);
  const givenTotal = num(summary.discounts.current);

  const notRead = statementNotReadText(summary.statementNotRead);
  const figuresNotRead = figuresNotReadLines(summary.figuresNotRead);
  return (
    <div className="j360-stack">
      {pricing}
      {notRead ? <div className="p2w-alert p2w-alert--error" role="alert">{notRead}</div> : null}
      {figuresNotRead.length ? (
        <div className="p2w-alert p2w-alert--error" role="alert">
          <strong>Figures not read from documents on file</strong> (a task has been raised to correct them):
          <ul>{figuresNotRead.map((line) => <li key={line}>{line}</li>)}</ul>
        </div>
      ) : null}

      <section className="j360-card" aria-label="Price sheet summary">
        <dl className="j360-tiles">
          <div>
            <dt>Price master</dt>
            <dd>{money(summary.net.standard)}</dd>
            <small>{money(summary.gross.standard)} less {money(summary.discounts.standard ?? '0')} entitled</small>
          </div>
          <div>
            <dt>Booking offer</dt>
            <dd>{money(summary.net.booking)}</dd>
            <small>From the booking docket: information only, never counted</small>
          </div>
          <div className="is-truth">
            <dt>{billedLabel}</dt>
            <dd>{money(netBilled)}</dd>
            <small>{invoiced ? `${invoiced} of ${summary.components} components ${summary.billedSource === 'ACCOUNT_STATEMENT' ? 'on the NDC' : 'invoiced'}`
              : summary.billedSource === 'ACCOUNT_STATEMENT' ? 'No NDC read yet' : 'No invoice read yet'}</small>
          </div>
          <div className={`is-offer ${varianceTone(variance)}`}>
            <dt>Offered to customer</dt>
            <dd>{money(summary.net.current)}</dd>
            <small>{signedMoney(variance) === '—' ? 'At the price master' : `${signedMoney(variance)} against the price master`}</small>
          </div>
        </dl>
        <OfferBar standard={summary.net.standard} booking={summary.net.booking} billed={invoiced ? summary.net.current : null} large />
        <p className="j360-sheet__legend">
          <span><i className="j360-offer__std" /> Price master</span>
          <span><i className="j360-offer__bk" /> Booking, where the invoice moved</span>
          <span>Fill: what the billing documents charge (NDC, cost sheet, customer ledger, invoices); a line no billing document carries yet is awaited, never taken from the booking</span>
        </p>
        <dl className="j360-paid">
          <div><dt>Received</dt><dd>{money(summary.paid.total)}</dd><small>{money(summary.paid.receipts)} receipts · {money(summary.paid.loan)} loan{summary.paid.loanWithoutReceipt ? '*' : ''}{summary.paid.oldVehicle ? ` · ${money(summary.paid.oldVehicle)} old vehicle` : ''}{summary.paid.refunds ? ` · − ${money(summary.paid.refunds)} refunded` : ''}</small></div>
          <div className={due !== null && due > 0 ? 'is-due' : 'is-clear'}><dt>Balance</dt><dd>{balanceText(summary.balanceDue)}</dd><small>{summary.paid.loanUnknown ? 'financed: the loan amount is not on file yet' : `against ${money(summary.payable)} payable${summary.ledgerDiscounts ? ` (after ${money(summary.ledgerDiscounts)} discount posted in the customer ledger)` : ''}${summary.accessoriesAddOn ? ` (including ${money(summary.accessoriesAddOn)} accessories add-on)` : ''}`}</small></div>
          <div><dt>Discounts given</dt><dd>{money(summary.discounts.current)}</dd>
            <small>{entitledTotal !== null && givenTotal !== null ? (givenTotal > entitledTotal ? `${money(String(givenTotal - entitledTotal))} more than entitled` : `within the ${money(summary.discounts.standard)} entitled`) : 'no scheme entitlement recorded'}</small></div>
          <div><dt>Lines to look at</dt><dd>{deal.flagged}</dd><small>{deal.flagged ? 'priced away from the master or the booking' : 'every line as expected'}</small></div>
        </dl>
      </section>

      <section className="j360-card" aria-label="Price sheet">
        <div className="j360-table-wrap">
          <table className="j360-table j360-sheet">
            <caption>Price sheet · tap a line to see which document reported each value</caption>
            <thead>
              <tr>
                <th scope="col">Component</th>
                <th scope="col" className="is-num">Price master</th>
                <th scope="col" className="j360-opted-cell">Opted</th>
                <th scope="col" className="is-num">Booking</th>
                <th scope="col" className="is-num">{billedLabel}</th>
                <th scope="col" className="is-num">Variance</th>
              </tr>
            </thead>
            {deal.categories.map((category) => (
              <tbody key={category.code} className={category.excluded ? 'is-excluded' : ''}>
                <tr className="j360-sheet__group">
                  <th scope="rowgroup" colSpan={SHEET_COLUMNS}>
                    {category.label}
                    {category.code === 'INSURANCE' && deal.insurance ? (
                      <InsuranceSource insurance={deal.insurance} tenantId={tenantId} journeyId={journeyId} accessToken={accessToken} />
                    ) : null}
                  </th>
                </tr>
                {category.components.map((row) => (
                  <ComponentRow key={row.key} row={row} journeyId={journeyId} open={open === row.key} onToggle={() => toggle(row.key)}
                    excludedNote={deal.insurance?.source !== 'SELF' && deal.insurance?.inDeal === false
                      ? 'Not confirmed in-house, not in the deal' : undefined} />
                ))}
                {category.components.length > 1 ? (
                  <tr className="is-total">
                    <th scope="row">{category.label} subtotal</th>
                    <td className="is-num" data-label="Price master">{money(category.totals.standard)}</td>
                    <td />
                    <td className="is-num" data-label="Booking">{money(category.totals.booking)}</td>
                    <td className="is-num is-truth" data-label="Invoice">{money(category.totals.billed)}</td>
                    <td />
                  </tr>
                ) : null}
              </tbody>
            ))}
            {deal.discounts.length ? (
              <tbody>
                <tr className="j360-sheet__group"><th scope="rowgroup" colSpan={SHEET_COLUMNS}>Less discounts and scheme benefits <small>entitled · booking · invoice</small></th></tr>
                {deal.discounts.map((row) => (
                  <DiscountRow key={row.key} row={row} journeyId={journeyId} tenantId={tenantId} accessToken={accessToken} open={open === `d:${row.key}`} onToggle={() => toggle(`d:${row.key}`)} />
                ))}
              </tbody>
            ) : null}
            <tfoot>
              {/* The variance is net.current less net.standard, so the cell it
                  sits beside has to BE net.current. It used to show netBilled,
                  the sum of the billed column, which is a different quantity --
                  the row then read 8,91,529 | 8,88,100 | 21,390 | -3,95,890,
                  three numbers and a variance belonging to a fourth that was
                  nowhere on the row. Reported 2026-10-24. What the invoices
                  have billed so far is still worth showing, but it is not the
                  net payable and it carries no variance. */}
              <tr>
                <th scope="row">Net payable</th>
                <td className="is-num" data-label="Price master">{money(summary.net.standard)}</td>
                <td />
                <td className="is-num" data-label="Booking">{money(summary.net.booking)}</td>
                <td className="is-num is-truth" data-label="Now payable">
                  {money(summary.net.current)}
                  {partly ? (
                    <small className="j360-sheet__partial">
                      {invoiced} of {summary.components} components invoiced
                    </small>
                  ) : null}
                </td>
                <td className={`is-num j360-variance ${varianceTone(variance)}`} data-label="Variance">{signedMoney(variance)}</td>
              </tr>
              <tr className="j360-sheet__subfoot">
                <th scope="row">Invoiced so far</th>
                <td />
                <td />
                <td />
                <td className="is-num" data-label="Invoiced so far">{money(netBilled)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="p2w-muted j360-footnote">
          {summary.deliveryStarted === false ? 'The variance is shown once delivery has started. ' : ''}
          {summary.billedSource === 'ACCOUNT_STATEMENT'
            ? 'This project reads the deal from the NDC (account statement); a booking with no NDC uses its cost sheet. '
              + '* From the Tally / DMS invoice, not the NDC / cost sheet: a line the NDC does not print is taken from it; '
              + 'a discount marked * is shown only and never counted (discounts come from the NDC / cost sheet). '
            : ''}
          Only the billing documents count: the NDC, the cost sheet, the customer ledger, the invoices, the policy, the RTO challan and the credit notes. Where more than one prints a line it is counted once, in that order, and the others check it. The booking docket is shown as offered and never counted or compared.
          Opted: the optional lines (insurance, accessories, extended warranty, every discount) show whether the customer took them, per the invoice once one is read, else per the billing document that bills them (never the booking docket); insurance follows the Inhouse / Self choice. Mandatory lines have nothing to opt.
          Variances compare a line only where both sides price it.
          {summary.notTaken?.length ? ` Not taken, so not in the standard: ${summary.notTaken.map((n) => `${n.label} ${money(n.standard)}`).join(', ')}.` : ''}
          {deal.insurance?.source === 'SELF' ? ' The customer arranged their own insurance: the premium is shown but kept out of every total.' : ''}
        </p>
      </section>

      {deal.scrappage ? <ScrappageCard scrappage={deal.scrappage} journeyId={journeyId} /> : null}

      {billingInvoices.length ? (
        <section className="j360-card" aria-label="Invoices in this sheet">
          <div className="j360-card__head">
            <h3 className="j360-h3">Invoices consolidated in this sheet</h3>
            <Link className="p2w-link" to={`/p2/journeys/${journeyId}/overview?tab=payments`}>See every line item</Link>
          </div>
          <ul className="j360-invoices">
            {billingInvoices.map((invoice) => (
              <li key={invoice.documentId}>
                <Link className="p2w-link" to={`/p2/journeys/${journeyId}/documents/${invoice.documentId}`}>{invoice.label}</Link>
                <span className="p2w-muted">{[invoice.number && String(invoice.number), invoice.date && recordField('invoice_date', invoice.date),
                  invoice.counted === false && (invoice.sameInvoiceAs?.length ? 'copy of a bill already counted' : 'not counted')]
                  .filter(Boolean).join(' · ')}</span>
                <b>{money(invoice.total)}</b>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {deal.creditNotes?.length ? (
        <section className="j360-card" aria-label="Credit notes">
          <div className="j360-card__head">
            <h3 className="j360-h3">Credit notes</h3>
            <span className="p2w-muted">Matched to a benefit by their amount (they print no reason); not added to any figure on this sheet</span>
          </div>
          <ul className="j360-invoices">
            {deal.creditNotes.map((note) => (
              <li key={note.documentId}>
                <Link className="p2w-link" to={`/p2/journeys/${journeyId}/documents/${note.documentId}`}>
                  {note.number ? `Credit note ${String(note.number)}` : 'Credit note'}
                </Link>
                <span className="p2w-muted">{[note.date && recordField('invoice_date', note.date), note.reason,
                  note.benefit ? `pays ${note.benefit.label}`
                    : note.benefitCandidates?.length ? 'matches more than one benefit: the PC names it'
                      : 'matches no benefit on the deal'].filter(Boolean).join(' · ')}</span>
                <b>{money(note.amount)}</b>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {deal.declared.length ? (
        <section className="j360-card" aria-label="Totals written on the documents">
          <h3 className="j360-h3">Totals as written on the documents</h3>
          <dl className="j360-facts">
            {deal.declared.map((item) => (
              <div key={item.key}>
                <dt>{item.label}</dt>
                <dd>{[item.booking && `Booking ${money(item.booking)}`, item.billed && `${summary.billedSource === 'ACCOUNT_STATEMENT' ? 'NDC' : 'Invoice'} ${money(item.billed)}`,
                  item.ledger && `Ledger ${money(item.ledger)}`].filter(Boolean).join(' · ') || '—'}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
    </div>
  );
}
