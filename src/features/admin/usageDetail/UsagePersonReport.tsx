import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import SectionCard from '../../../components/SectionCard';
import { getEngagement, OUTSIDE_PROJECT } from '../../../services/audit-core/taskManager';
import { getUsageReport, type UsagePerson } from '../../../services/security/usageDetail';
import { formatWhenIst } from '../../announcements/announcementLogic';
import PersonDayPanel from '../../task-manager/PersonDayPanel';
import { addDays, istToday, minutesText, roleLabel } from '../../task-manager/tmFormat';
import { reasonLabel } from '../loginActivity/loginActivityLogic';
import { deviceText } from '../deviceText';
import { platformLabel, quickAddressChanges, SWITCH_WINDOW_MINUTES } from './usageDetailLogic';

const MAX_DAYS = 93;
const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Please try again.');

/** One person's usage: addresses and sign-ins (Security), time, sessions and screens by day (Audit Core). */
export default function UsagePersonReport({ person, accessToken }: { person: UsagePerson; accessToken: string }) {
  const [range, setRange] = useState(() => ({ from: addDays(istToday(), -6), to: istToday() }));
  const [pickedProject, setPickedProject] = useState('');
  const [day, setDay] = useState('');
  const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;
  const rangeOk = days >= 1 && days <= MAX_DAYS;

  const report = useQuery({
    queryKey: ['security', 'usage-detail', person.userId, range.from, range.to],
    queryFn: () => getUsageReport(accessToken, person.userId, range.from, range.to),
    enabled: rangeOk,
    retry: false,
  });
  // Time with no Project open (myHR, administration) is kept apart (2026-12-23).
  const projects = report.data ? [...report.data.projects, { tenantId: OUTSIDE_PROJECT, name: 'Outside a Project (myHR, administration)', role: '' }] : [];
  const tenantId = projects.some((p) => p.tenantId === pickedProject) ? pickedProject : projects[0]?.tenantId ?? '';
  const role = projects.find((p) => p.tenantId === tenantId)?.role;
  const usage = useQuery({
    queryKey: ['tm-engagement', 'admin', tenantId, range.from, range.to, 'day'],
    queryFn: () => getEngagement('admin', tenantId, range.from, range.to, 'day', accessToken),
    enabled: Boolean(tenantId) && rangeOk,
    staleTime: 60_000,
  });
  const mine = usage.data?.people.find((p) => p.actorId === person.userId);
  const used = (mine?.periods ?? []).filter((p) => p.sessions > 0 || p.activeMinutes > 0)
    .sort((a, b) => b.periodStart.localeCompare(a.periodStart));

  const signIns = report.data?.signIns ?? [];
  const ok = signIns.filter((s) => s.outcome === 'SUCCESS').length;
  const changes = quickAddressChanges(signIns);
  const opens = report.data?.opens ?? [];
  const reopened = opens.reduce((sum, o) => sum + o.times, 0);

  return (
    <>
      <SectionCard title={person.name} description={`${person.email} · usage detail on since ${formatWhenIst(person.enabledAt)}`}>
        <div className="ud-filters">
          <label><span>From</span><input type="date" value={range.from} max={range.to} onChange={(e) => { setRange({ ...range, from: e.target.value }); setDay(''); }} /></label>
          <label><span>To</span><input type="date" value={range.to} min={range.from} max={istToday()} onChange={(e) => { setRange({ ...range, to: e.target.value }); setDay(''); }} /></label>
          {projects.length > 1 ? (
            <label><span>Project (time and screens)</span>
              <select value={tenantId} onChange={(e) => { setPickedProject(e.target.value); setDay(''); }}>
                {projects.map((p) => <option key={p.tenantId} value={p.tenantId}>{p.name}</option>)}
              </select>
            </label>
          ) : null}
        </div>
        {!rangeOk ? <div className="uc01-admin-message uc01-admin-message--error" role="alert">Choose a range of 1 to {MAX_DAYS} days.</div> : null}
        {report.isError ? <div className="uc01-admin-message uc01-admin-message--error" role="alert">The usage could not be loaded. {messageOf(report.error)}</div> : null}
        {report.isLoading ? <p>Loading…</p> : null}
        {report.data ? (
          <dl className="tm-tiles">
            <div><dt>IP addresses</dt><dd>{report.data.addresses.length}</dd></div>
            <div><dt>Sign-ins</dt><dd>{ok}</dd><span>{signIns.length - ok} refused{reopened ? ` · reopened ${reopened} time${reopened === 1 ? '' : 's'} without password` : ''}</span></div>
            <div><dt>Active time</dt><dd>{mine ? minutesText(mine.totals.activeMinutes) : '—'}</dd><span>{mine ? `on ${mine.totals.daysActive} day${mine.totals.daysActive === 1 ? '' : 's'}` : ''}</span></div>
            <div><dt>Times used</dt><dd>{mine ? mine.totals.sessions : '—'}</dd><span>a break of 30 minutes starts a new one</span></div>
          </dl>
        ) : null}
        {changes > 0 ? (
          <p className="ud-note">{changes} time{changes === 1 ? '' : 's'} a sign-in came from a different IP within {SWITCH_WINDOW_MINUTES} minutes of the one before: two devices in use together, or the login used by more than one person.</p>
        ) : null}
      </SectionCard>

      {report.data ? (
        <SectionCard title="IP addresses" description="Every sign-in, and, from when usage detail was switched on, every address seen while signed in.">
          {report.data.addresses.length === 0 ? <p>None in these days.</p> : (
            <div className="uc01-admin-table-wrap">
              <table className="uc01-admin-table">
                <thead><tr><th>IP address</th><th>Device</th><th>Sign-ins</th><th>Days</th><th>First seen</th><th>Last seen</th><th>Other people on it</th></tr></thead>
                <tbody>
                  {report.data.addresses.map((a) => (
                    <tr key={a.ip}>
                      <td data-label="IP address"><strong className="ud-ip">{a.ip}</strong></td>
                      <td data-label="Device">{a.platforms.length ? a.platforms.map(platformLabel).join(', ') : '—'}</td>
                      <td data-label="Sign-ins">{a.signIns}</td>
                      <td data-label="Days">{a.daysSeen}</td>
                      <td data-label="First seen">{formatWhenIst(a.firstSeenAt)}</td>
                      <td data-label="Last seen">{formatWhenIst(a.lastSeenAt)}</td>
                      <td className="ud-last" data-label="Other people on it">{a.otherPeople || 'None'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      ) : null}

      {report.data ? (
        <SectionCard title="Time and screens by day" description="Open a day to see the screens and tabs used and the minutes on each.">
          {usage.isLoading && tenantId ? <p>Loading…</p> : null}
          {usage.isError ? <div className="uc01-admin-message uc01-admin-message--error" role="alert">Time could not be loaded. {messageOf(usage.error)}</div> : null}
          {usage.data && used.length === 0 ? <p>No use recorded in these days.</p> : null}
          {used.length > 0 ? (
            <div className="uc01-admin-table-wrap">
              <table className="uc01-admin-table">
                <thead><tr><th>Day</th><th>Active</th><th>Idle</th><th>Times used</th><th>First – last</th><th><span className="visually-hidden">Open</span></th></tr></thead>
                <tbody>
                  {used.map((p) => (
                    <tr key={p.periodStart}>
                      <td data-label="Day"><strong>{p.label}</strong></td>
                      <td data-label="Active">{minutesText(p.activeMinutes)}</td>
                      <td data-label="Idle">{minutesText(p.idleMinutes)}</td>
                      <td data-label="Times used">{p.sessions}</td>
                      <td data-label="First – last">{p.usualStart ? `${p.usualStart} – ${p.usualEnd ?? '—'}` : '—'}</td>
                      <td><div className="uc01-admin-row-actions"><button type="button" className="uc01-admin-button uc01-admin-button--compact" aria-expanded={day === p.periodStart} onClick={() => setDay(day === p.periodStart ? '' : p.periodStart)}>{day === p.periodStart ? 'Close' : 'Screens'}</button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {role ? <p className="ud-role">Role: {roleLabel(role.toUpperCase())}</p> : null}
        </SectionCard>
      ) : null}

      {day && tenantId ? (
        <div className="p2-screen p2w">
          <PersonDayPanel mode="admin" tenantId={tenantId} accessToken={accessToken} actorId={person.userId} day={day} onClose={() => setDay('')} />
        </div>
      ) : null}

      {signIns.length > 0 ? (
        <SectionCard title="Sign-ins" description={signIns.length >= 1000 ? 'The latest 1,000 in these days.' : `${signIns.length} in these days, newest first.`}>
          <div className="uc01-admin-table-wrap ud-scroll">
            <table className="uc01-admin-table">
              <thead><tr><th>When</th><th>Result</th><th>Device</th><th>IP address</th></tr></thead>
              <tbody>
                {signIns.map((s, i) => (
                  <tr key={`${s.at}-${i}`}>
                    <td data-label="When">{formatWhenIst(s.at)}</td>
                    <td data-label="Result">{s.outcome === 'SUCCESS' ? 'Signed in' : `Refused: ${reasonLabel(s.reason) || 'no reason given'}`}</td>
                    <td data-label="Device">{deviceText(s)}</td>
                    <td className="ud-last" data-label="IP address"><span className="ud-ip">{s.ip ?? '—'}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}

      {opens.length > 0 ? (
        <SectionCard title="Reopened without password" description="Kept signed in: one line a day for each device.">
          <div className="uc01-admin-table-wrap ud-scroll">
            <table className="uc01-admin-table">
              <thead><tr><th>First that day</th><th>Last that day</th><th>Times</th><th>Device</th></tr></thead>
              <tbody>
                {opens.map((o) => (
                  <tr key={`${o.firstAt}-${o.lastAt}`}>
                    <td data-label="First that day">{formatWhenIst(o.firstAt)}</td>
                    <td data-label="Last that day">{formatWhenIst(o.lastAt)}</td>
                    <td data-label="Times">{o.times}</td>
                    <td className="ud-last" data-label="Device">{deviceText(o)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}
    </>
  );
}
