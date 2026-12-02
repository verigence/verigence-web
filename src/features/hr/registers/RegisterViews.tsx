import { useMemo, useState } from 'react';

import SectionCard from '../../../components/SectionCard';
import type { AttendanceRegister, ClaimsRegister } from '../../../services/hr/registers';
import { formatMoney } from '../approvals/approvalFormat';
import { formatHoursShort, formatMinutes, weekdayHeader } from '../attendance/calendarFormat';
import { codeTag, formatDays } from './registerPeriod';

const CLAIM_STATUS: Record<string, { label: string; tag: string }> = {
  SUBMITTED: { label: 'Submitted', tag: 'warm-gray' },
  CORRECTION_REQUESTED: { label: 'Correction asked', tag: 'magenta' },
  APPROVED: { label: 'Approved', tag: 'green' },
  HANDED_TO_PAYROLL: { label: 'With payroll', tag: 'blue' },
  PAID: { label: 'Paid', tag: 'teal' },
  REJECTED: { label: 'Rejected', tag: 'red' },
  CANCELLED: { label: 'Cancelled', tag: 'outline' },
};

const matches = (needle: string, p: { employeeName: string; employeeCode: string }) =>
  !needle || p.employeeName.toLowerCase().includes(needle) || p.employeeCode.toLowerCase().includes(needle);

/** The attendance register on screen: tiles, Sunday swaps, the day-by-day table and its legend. */
export function AttendanceView({ data, today, needle }: { data: AttendanceRegister; today: string; needle: string }) {
  const people = useMemo(() => data.people.filter((p) => matches(needle, p)), [data.people, needle]);
  const sum = (key: keyof AttendanceRegister['people'][number]['totals']) =>
    people.reduce((total, p) => total + Number(p.totals[key] ?? 0), 0);
  const swapped = data.swaps.reduce((n, s) => n + s.employees.length, 0);

  return (
    <>
      <p className="hr-count">
        {people.length} {people.length === 1 ? 'person' : 'people'}
        {data.countedTo < data.to ? ` · counted to today (${weekdayHeader(data.countedTo).day})` : ''}
      </p>
      <div className="hr-cal-tiles">
        <div><span>Days worked</span><strong>{formatDays(sum('daysWorked'))}</strong><small>of {formatDays(sum('eligibleDays'))} eligible</small></div>
        <div><span>Hours worked</span><strong>{formatMinutes(sum('minutes'))}</strong></div>
        <div><span>Paid leave</span><strong>{formatDays(sum('paidLeaveDays'))}</strong><small>days</small></div>
        <div className={sum('unpaidLeaveDays') ? 'is-attention' : undefined}><span>Unpaid leave</span><strong>{formatDays(sum('unpaidLeaveDays'))}</strong><small>days</small></div>
        <div className={sum('absentDays') ? 'is-attention' : undefined}><span>Absent</span><strong>{formatDays(sum('absentDays'))}</strong><small>days</small></div>
        <div><span>Sundays/holidays worked</span><strong>{formatDays(sum('workedOnOffDays') + sum('compOffDays'))}</strong><small>{swapped ? `${swapped} in swaps, ` : ''}{formatDays(sum('compOffDays'))} comp-off</small></div>
      </div>

      {data.swaps.length > 0 && (
        <div className="uc01-admin-message uc01-admin-message--info hr-reg-swaps">
          <strong>Sunday swaps (bandh or strike)</strong>
          <ul>
            {data.swaps.map((s) => (
              <li key={`${s.sunday}-${s.swapDay}`}>
                Worked Sunday {weekdayHeader(s.sunday).day} in place of {weekdayHeader(s.swapDay).weekday} {weekdayHeader(s.swapDay).day} ({s.groupSize} people):{' '}
                {s.employees.map((e) => e.employeeName).join(', ')}
              </li>
            ))}
          </ul>
        </div>
      )}

      <SectionCard title="Register" description="Each day's code and hours. Tap a code for what it means; the legend is below the table.">
        {people.length === 0 ? (
          <div className="uc01-admin-state">No one in this period.</div>
        ) : (
          <div className="hr-reg-scroll" tabIndex={0} aria-label="Attendance register table, scrolls sideways">
            <table className="hr-reg-table">
              <thead>
                <tr>
                  <th className="hr-reg-sticky" scope="col">Employee</th>
                  {data.days.map((d) => {
                    const h = weekdayHeader(d);
                    return (
                      <th key={d} scope="col" className={`hr-reg-day${d === today ? ' is-today' : ''}${h.weekday.startsWith('Sun') ? ' is-sunday' : ''}`}>
                        <span>{h.weekday.slice(0, 2)}</span><small>{h.day.slice(0, 2)}</small>
                      </th>
                    );
                  })}
                  <th scope="col" className="hr-reg-num">Eligible</th>
                  <th scope="col" className="hr-reg-num">Worked</th>
                  <th scope="col" className="hr-reg-num">Paid leave</th>
                  <th scope="col" className="hr-reg-num">Unpaid</th>
                  <th scope="col" className="hr-reg-num">Absent</th>
                  <th scope="col" className="hr-reg-num">Hours</th>
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.employeeId}>
                    <th scope="row" className="hr-reg-sticky">
                      <strong>{p.employeeName}</strong>
                      <small>{p.employeeCode}{p.designation ? ` · ${p.designation}` : ''}</small>
                    </th>
                    {p.days.map((d) => (
                      <td key={d.date} className="hr-reg-cell" title={[d.meaning, d.note].filter(Boolean).join(' · ') || undefined}>
                        {d.code && <span className={`hr-tag hr-tag--${codeTag(d.code)}`}>{d.code}</span>}
                        {d.minutes > 0 && <small>{formatHoursShort(d.minutes)}</small>}
                      </td>
                    ))}
                    <td className="hr-reg-num">{formatDays(p.totals.eligibleDays)}</td>
                    <td className="hr-reg-num">
                      <strong>{formatDays(p.totals.daysWorked)}</strong>
                      {p.totals.workedOnOffDays > 0 && <small>incl. {formatDays(p.totals.workedOnOffDays)} swap Sun</small>}
                      {p.totals.compOffDays > 0 && <small>+{formatDays(p.totals.compOffDays)} comp-off</small>}
                    </td>
                    <td className="hr-reg-num">{formatDays(p.totals.paidLeaveDays)}</td>
                    <td className="hr-reg-num">{formatDays(p.totals.unpaidLeaveDays)}</td>
                    <td className={`hr-reg-num${p.totals.absentDays ? ' is-attention' : ''}`}>
                      {formatDays(p.totals.absentDays)}
                      {p.totals.leaveAppliedDays > 0 && <small>+{formatDays(p.totals.leaveAppliedDays)} applied</small>}
                    </td>
                    <td className="hr-reg-num">{formatMinutes(p.totals.minutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <details className="hr-reg-legend">
          <summary>Legend</summary>
          <dl>
            {data.legend.map((l) => (
              <div key={l.code}>
                <dt><span className={`hr-tag hr-tag--${codeTag(l.code)}`}>{l.code}</span></dt>
                <dd>{l.meaning}</dd>
              </div>
            ))}
          </dl>
          <p>
            Eligible working days are the person's working days while employed (Sundays and their holidays left out, a half-day holiday 0.5).
            A Sunday or holiday worked earns a comp-off and is not counted as an extra day; a Sunday worked in a swap counts in place of the swap day.
            Payroll is not changed by this register.
          </p>
        </details>
      </SectionCard>
    </>
  );
}

/** Reimbursements on screen: tiles, totals by person and category, and every claim. */
export function ClaimsView({ data, needle }: { data: ClaimsRegister; needle: string }) {
  const [everyone, setEveryone] = useState(false);
  const people = data.people.filter((p) => matches(needle, p) && (everyone || p.totals.count > 0));
  const claims = data.claims.filter((c) => matches(needle, c));
  const used = data.categories.filter((c) => data.claims.some((x) => x.category === c.code));
  const s = data.summary;

  return (
    <>
      <div className="hr-cal-tiles">
        <div><span>Claims</span><strong>{s.count}</strong><small>by expense date</small></div>
        <div><span>Claimed</span><strong>{formatMoney(s.claimed)}</strong></div>
        <div className="is-good"><span>Approved</span><strong>{formatMoney(s.approved)}</strong><small>incl. paid</small></div>
        <div><span>Paid</span><strong>{formatMoney(s.paid)}</strong></div>
        <div><span>Waiting</span><strong>{formatMoney(s.waiting)}</strong></div>
        <div className={s.rejected ? 'is-attention' : undefined}><span>Rejected</span><strong>{formatMoney(s.rejected)}</strong></div>
      </div>

      <SectionCard
        title="By person"
        description="Claimed counts every claim not cancelled; category amounts leave out rejected and cancelled claims."
        action={
          <label className="hr-reg-check">
            <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} /> Show everyone
          </label>
        }
      >
        {people.length === 0 ? (
          <div className="uc01-admin-state">No reimbursements in this period.</div>
        ) : (
          <div className="hr-reg-scroll" tabIndex={0} aria-label="Reimbursements by person, scrolls sideways">
            <table className="hr-reg-table hr-reg-table--money">
              <thead>
                <tr>
                  <th className="hr-reg-sticky" scope="col">Employee</th>
                  <th scope="col" className="hr-reg-num">Claims</th>
                  <th scope="col" className="hr-reg-num">Claimed</th>
                  <th scope="col" className="hr-reg-num">Approved</th>
                  <th scope="col" className="hr-reg-num">Paid</th>
                  <th scope="col" className="hr-reg-num">Waiting</th>
                  <th scope="col" className="hr-reg-num">Rejected</th>
                  {used.map((c) => <th key={c.code} scope="col" className="hr-reg-num">{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.employeeId}>
                    <th scope="row" className="hr-reg-sticky"><strong>{p.employeeName}</strong><small>{p.employeeCode}</small></th>
                    <td className="hr-reg-num">{p.totals.count}</td>
                    <td className="hr-reg-num">{formatMoney(p.totals.claimed)}</td>
                    <td className="hr-reg-num">{formatMoney(p.totals.approved)}</td>
                    <td className="hr-reg-num">{formatMoney(p.totals.paid)}</td>
                    <td className="hr-reg-num">{formatMoney(p.totals.waiting)}</td>
                    <td className="hr-reg-num">{formatMoney(p.totals.rejected)}</td>
                    {used.map((c) => <td key={c.code} className="hr-reg-num">{p.byCategory[c.code] ? formatMoney(p.byCategory[c.code]) : '—'}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard title="Claims" description={`${claims.length} ${claims.length === 1 ? 'claim' : 'claims'}, by expense date.`}>
        {claims.length === 0 ? (
          <div className="uc01-admin-state">No claims.</div>
        ) : (
          <div className="hr-reg-scroll" tabIndex={0} aria-label="Claims, scrolls sideways">
            <table className="hr-reg-table hr-reg-table--lines">
              <thead>
                <tr>
                  <th className="hr-reg-sticky" scope="col">Employee</th>
                  <th scope="col">Date</th>
                  <th scope="col">Category</th>
                  <th scope="col" className="hr-reg-num">Amount</th>
                  <th scope="col">Status</th>
                  <th scope="col">Payroll month</th>
                  <th scope="col">Description</th>
                </tr>
              </thead>
              <tbody>
                {claims.map((c) => {
                  const status = CLAIM_STATUS[c.status] ?? { label: c.status, tag: 'outline' };
                  return (
                    <tr key={c.claimId}>
                      <th scope="row" className="hr-reg-sticky"><strong>{c.employeeName}</strong><small>{c.employeeCode}</small></th>
                      <td>{weekdayHeader(c.expenseDate).day}</td>
                      <td>{c.categoryLabel}{c.distanceKm ? <small>{c.distanceKm} km</small> : null}</td>
                      <td className="hr-reg-num">{formatMoney(c.amount)}</td>
                      <td>
                        <span className={`hr-tag hr-tag--${status.tag}`}>{status.label}</span>
                        {c.waitingFor && <small>with {c.waitingFor}</small>}
                      </td>
                      <td>{c.payrollMonth}</td>
                      <td className="hr-reg-desc">{c.description || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </>
  );
}
