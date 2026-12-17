import { useState } from 'react';
import '../styles/uc03-p2.css';
import '../styles/uc03-p2-workspace.css';
import '../styles/uc03-p2-missing-documents.css';

import PageHeader from '../components/PageHeader';
import MissingDocumentsPanel from '../features/uc03-p2/missing/MissingDocumentsPanel';
import MissingDocumentsReport from '../features/uc03-p2/missing/MissingDocumentsReport';
import { periodStart } from '../services/audit-core/uc03MissingDocuments';
import { istDate } from '../services/audit-core/uc03MyWork';
import { useProjectContextStore } from '../store/projectContextStore';
import { useSessionStore } from '../store/sessionStore';

const PERIODS = [
  { days: 7, label: 'Last 7 days' },
  { days: 31, label: 'Last 31 days' },
];

/**
 * Missing documents of the journeys that have deliveries, day by day, just the
 * names (product owner 2026-11-02), for the Team Lead, PM and Executive across
 * the Project. A PC sees the same inside their Tracker (2026-11-03), not here.
 */
export default function P2MissingDocumentsPage() {
  const project = useProjectContextStore((s) => s.selectedProject);
  const accessToken = useSessionStore((s) => s.accessToken);
  const tenantId = project?.tenantId;
  const operatingRole = String(project?.operatingRole ?? '');
  // The Reviewer gets the supervisors' report, over their mapped outlets (product owner 2026-12-17).
  const reviewer = operatingRole === 'REVIEWER';
  const supervisor = ['TL', 'PM', 'EXECUTIVE'].includes(operatingRole) || reviewer;
  const [days, setDays] = useState(31);

  return (
    <div className="screen-stack p2-screen p2w p2md">
      <PageHeader
        eyebrow="DealGuard"
        title="Missing documents"
        description={reviewer
          ? 'Documents still missing on the journeys that have deliveries, across the outlets you are mapped to: by document, or by dealership and outlet.'
          : supervisor
          ? 'Documents still missing on the journeys that have deliveries, across the Project: by document, or by dealership and outlet.'
          : 'Documents still missing on the journeys of your outlets that have deliveries, by delivery day.'}
      />
      {!tenantId || !accessToken ? (
        <div className="p2w-alert p2w-alert--error" role="alert">Select a project to continue.</div>
      ) : (
        <>
          <div className="p2md-bar">
            <div className="p2w-segment" role="tablist" aria-label="Period">
              {PERIODS.map((p) => (
                <button key={p.days} type="button" role="tab" aria-selected={days === p.days}
                  className={days === p.days ? 'is-active' : undefined} onClick={() => setDays(p.days)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          {supervisor ? (
            <MissingDocumentsReport tenantId={tenantId} accessToken={accessToken} from={periodStart(days)} to={istDate()} />
          ) : (
            <MissingDocumentsPanel tenantId={tenantId} accessToken={accessToken} from={periodStart(days)}
              to={istDate()} supervisor={supervisor} />
          )}
        </>
      )}
    </div>
  );
}
