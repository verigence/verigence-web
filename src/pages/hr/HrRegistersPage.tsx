import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import PageHeader from '../../components/PageHeader';
import { ATTENDANCE_PERMISSION } from '../../services/hr/attendance';
import { hrErrorMessage } from '../../services/hr/client';
import {
  fetchAttendanceRegisterFile,
  fetchClaimsRegisterFile,
  getAttendanceRegister,
  getClaimsRegister,
  type AttendanceRegister,
  type ClaimsRegister,
  type RegisterProject,
} from '../../services/hr/registers';
import { useSessionStore } from '../../store/sessionStore';
import { todayIst } from '../../features/hr/attendance/attendanceFormat';
import { downloadPdf } from '../../features/hr/payroll/pdf';
import { useHrAccess, useLeadsAProject } from '../../features/hr/hrQueries';
import { AttendanceView, ClaimsView } from '../../features/hr/registers/RegisterViews';
import {
  periodFor,
  periodLabel,
  periodProblem,
  registerFileName,
  stepAnchor,
  type PeriodKind,
} from '../../features/hr/registers/registerPeriod';
import '../../styles/hr-attendance.css';
import '../../styles/hr-calendar.css';
import '../../styles/hr-register.css';

type Tab = 'attendance' | 'claims';


/**
 * Attendance and reimbursement registers for a week, a month or chosen dates (product owner,
 * 2 Dec 2026). Team Leads, Project Managers and Executives see the people on their projects; HR,
 * System Admin and the CEO see everyone. The Excel download is offered to HR and
 * System Admin, and to a Project Manager or Executive for their projects (the server decides and
 * says so in `canDownload`); a Team Lead sees the register only.
 */
export default function HrRegistersPage() {
  const accessToken = useSessionStore((state) => state.accessToken);
  const access = useHrAccess();
  const leads = useLeadsAProject();
  const allowed = leads || access.can(ATTENDANCE_PERMISSION.readAll) || access.can('hr.claim.review');
  const today = todayIst();
  const [tab, setTab] = useState<Tab>('attendance');
  const [kind, setKind] = useState<PeriodKind>('month');
  const [anchor, setAnchor] = useState(today);
  const [custom, setCustom] = useState(() => ({ from: `${today.slice(0, 7)}-01`, to: today }));
  const [project, setProject] = useState('');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const period = periodFor(kind, anchor, custom);
  const rangeProblem = periodProblem(period, today);
  const ready = Boolean(accessToken) && allowed && !rangeProblem;

  const attendance = useQuery({
    queryKey: ['hr', 'registers', 'attendance', period.from, period.to, project],
    queryFn: () => getAttendanceRegister(accessToken!, period.from, period.to, project || undefined),
    enabled: ready && tab === 'attendance',
    retry: false,
    refetchOnWindowFocus: false,
  });
  const claims = useQuery({
    queryKey: ['hr', 'registers', 'claims', period.from, period.to, project],
    queryFn: () => getClaimsRegister(accessToken!, period.from, period.to, project || undefined),
    enabled: ready && tab === 'claims',
    retry: false,
    refetchOnWindowFocus: false,
  });
  const active = tab === 'attendance' ? attendance : claims;
  const data = active.data as AttendanceRegister | ClaimsRegister | undefined;
  const projects: RegisterProject[] = data?.projects ?? [];
  const needle = search.trim().toLowerCase();

  const download = async () => {
    setBusy(true);
    setProblem('');
    try {
      const load = tab === 'attendance' ? fetchAttendanceRegisterFile : fetchClaimsRegisterFile;
      await downloadPdf(
        () => load(accessToken!, period.from, period.to, project || undefined),
        registerFileName(tab === 'attendance' ? 'attendance' : 'reimbursement', period, project || undefined),
      );
    } catch (error) {
      setProblem(hrErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (access.loading) return <div className="uc01-admin-state">Loading…</div>;
  if (!allowed) {
    return (
      <section className="uc01-admin-page" aria-label="Attendance and reimbursement register">
        <PageHeader eyebrow="HR" title="Attendance & reimbursement register" />
        <div className="uc01-admin-state uc01-admin-state--error">
          <strong>This view is for Team Leads, Project Managers, Executives, HR and System Admin.</strong>
        </div>
      </section>
    );
  }

  return (
    <section className="uc01-admin-page hr-page hr-reg-page" aria-label="Attendance and reimbursement register">
      <PageHeader
        eyebrow="HR"
        title="Attendance & reimbursement register"
        description="Days present, leave and absence with hours, days worked and eligible working days; and reimbursements, for a week, a month or chosen dates."
      />

      <div className="hr-switcher hr-reg-tabs" role="tablist" aria-label="Register">
        {(['attendance', 'claims'] as const).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} className={`hr-switcher__item${tab === t ? ' is-active' : ''}`} onClick={() => setTab(t)}>
            {t === 'attendance' ? 'Attendance' : 'Reimbursements'}
          </button>
        ))}
      </div>

      <div className="hr-reg-toolbar">
        <div className="hr-switcher" role="tablist" aria-label="Period">
          {(['week', 'month', 'custom'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} className={`hr-switcher__item${kind === k ? ' is-active' : ''}`} onClick={() => setKind(k)}>
              {k === 'week' ? 'Week' : k === 'month' ? 'Month' : 'Custom'}
            </button>
          ))}
        </div>
        {kind === 'custom' ? (
          <div className="hr-reg-dates">
            <label className="hr-ov-field">
              <span>From</span>
              <input type="date" max={today} value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
            </label>
            <label className="hr-ov-field">
              <span>To</span>
              <input type="date" min={custom.from || undefined} value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} />
            </label>
          </div>
        ) : (
          <div className="hr-ov-date hr-reg-step">
            <button type="button" className="uc01-admin-button" aria-label={kind === 'week' ? 'Previous week' : 'Previous month'} onClick={() => setAnchor(stepAnchor(kind, anchor, -1))}>‹</button>
            <span className="hr-reg-period" aria-live="polite">{periodLabel(kind, period)}</span>
            <button
              type="button"
              className="uc01-admin-button"
              aria-label={kind === 'week' ? 'Next week' : 'Next month'}
              disabled={stepAnchor(kind, anchor, 1) > today}
              onClick={() => setAnchor(stepAnchor(kind, anchor, 1))}
            >›</button>
          </div>
        )}
        <label className="hr-ov-field">
          <span>Project</span>
          <select value={project} onChange={(e) => setProject(e.target.value)}>
            <option value="">All</option>
            {projects.map((p) => <option key={p.projectCode} value={p.projectCode}>{p.projectName || p.projectCode}</option>)}
          </select>
        </label>
        <label className="hr-ov-field hr-ov-field--grow">
          <span>Search</span>
          <input type="search" value={search} placeholder="Name or code" onChange={(e) => setSearch(e.target.value)} />
        </label>
        {data?.canDownload && (
          <button type="button" className="uc01-admin-button uc01-admin-button--primary hr-reg-download" disabled={busy || Boolean(rangeProblem)} onClick={() => void download()}>
            {busy ? 'Preparing…' : 'Download Excel'}
          </button>
        )}
      </div>

      {rangeProblem && <div className="uc01-admin-message uc01-admin-message--error" role="alert">{rangeProblem}</div>}
      {problem && <div className="uc01-admin-message uc01-admin-message--error" role="alert">{problem}</div>}
      {active.isLoading && <div className="uc01-admin-state">Loading the register…</div>}
      {active.isError && (
        <div className="uc01-admin-state uc01-admin-state--error" role="alert">
          <strong>The register could not be loaded.</strong>
          <span>{hrErrorMessage(active.error)}</span>
          <button type="button" className="uc01-admin-button" onClick={() => active.refetch()}>Try again</button>
        </div>
      )}

      {tab === 'attendance' && attendance.data && <AttendanceView data={attendance.data} today={today} needle={needle} />}
      {tab === 'claims' && claims.data && <ClaimsView data={claims.data} needle={needle} />}
    </section>
  );
}
