import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import LocationCheckPanel from '../features/admin/usageDetail/LocationCheckPanel';
import UsagePersonReport from '../features/admin/usageDetail/UsagePersonReport';
import { shownPeople } from '../features/admin/usageDetail/usageDetailLogic';
import { formatWhenIst } from '../features/announcements/announcementLogic';
import { setLocationCheck } from '../services/security/locationCheck';
import { getUsagePeople, setUsageDetail, type UsagePerson } from '../services/security/usageDetail';
import { useSessionStore } from '../store/sessionStore';
import '../styles/uc03-p2.css';
import '../styles/uc03-p2-workspace.css';
import '../styles/uc03-p2-daily-report.css';
import '../styles/task-manager.css';
import '../styles/feature-rollout.css';
import '../styles/usage-detail.css';

const KEY = ['security', 'usage-detail', 'people'];
const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Please try again.');

/** SuperAdmin: usage detail (IPs, sign-ins, time, screens), off for everyone and switched on person by person. */
export default function AdminUsageDetailPage() {
  const accessToken = useSessionStore((state) => state.accessToken);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [onlyOn, setOnlyOn] = useState(false);
  const [openId, setOpenId] = useState('');

  const people = useQuery({ queryKey: KEY, queryFn: () => getUsagePeople(accessToken!), enabled: Boolean(accessToken), retry: false });
  const rows = useMemo(() => shownPeople(people.data ?? [], search, onlyOn), [people.data, search, onlyOn]);
  const on = (people.data ?? []).filter((p) => p.enabled).length;
  const checked = (people.data ?? []).filter((p) => p.locationCheck).length;
  const open = (people.data ?? []).find((p) => p.userId === openId && (p.enabled || p.locationCheck));

  const change = useMutation({
    mutationFn: async ({ p, what }: { p: UsagePerson; what: 'usage' | 'location' }) => {
      if (what === 'usage') await setUsageDetail(accessToken!, p.userId, !p.enabled);
      else await setLocationCheck(accessToken!, p.userId, !p.locationCheck);
    },
    onSettled: async (_data, _error, { p }) => {
      await queryClient.invalidateQueries({ queryKey: ['security', 'location-check', p.userId] });
      await queryClient.invalidateQueries({ queryKey: KEY });
    },
  });

  return (
    <section className="uc01-admin-page hr-page" aria-label="Usage detail">
      <PageHeader
        eyebrow="Administration"
        title="Usage detail"
        description="For the people you choose: the IP addresses they use, how often they sign in, how long they use Verigence and which screens. The location check lets a person sign in only from their registered location. Both are off for everyone until you switch a person on. Only SuperAdmin sees this page."
      />
      {people.isError ? <div className="uc01-admin-message uc01-admin-message--error" role="alert">People could not be loaded. {messageOf(people.error)}</div> : null}
      {change.isError ? <div className="uc01-admin-message uc01-admin-message--error" role="alert">The change was not saved. {messageOf(change.error)}</div> : null}

      <SectionCard title="People" description={people.isLoading ? 'Loading…' : `Usage detail is on for ${on} and the location check for ${checked} of ${people.data?.length ?? 0}.`}>
        <div className="ud-tools">
          <input type="search" aria-label="Search by name or email" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
          <label><input type="checkbox" checked={onlyOn} onChange={(e) => setOnlyOn(e.target.checked)} /> Only people switched on</label>
        </div>
        {people.data && rows.length === 0 ? <p>No one matches.</p> : null}
        {rows.length > 0 ? (
          <ul className="rollout-people ud-scroll">
            {rows.map((p) => (
              <li key={p.userId}>
                <span className="rollout-person">
                  <strong>{p.name}</strong>
                  <small>{[p.email, p.roles.join(', ')].filter(Boolean).join(' · ')}</small>
                  {p.enabled ? <small>On since {formatWhenIst(p.enabledAt)}{p.enabledBy ? ` by ${p.enabledBy}` : ''}</small> : null}
                </span>
                <span className="rollout-controls">
                  {p.enabled || p.locationCheck ? (
                    <button type="button" className="uc01-admin-button" aria-expanded={openId === p.userId} onClick={() => setOpenId(openId === p.userId ? '' : p.userId)}>
                      {openId === p.userId ? 'Close' : 'Open'}
                    </button>
                  ) : null}
                  <span className="ud-switch"><span aria-hidden="true">Usage detail</span>
                    <button type="button" role="switch" className="rollout-toggle" aria-checked={p.enabled} aria-label={`Usage detail for ${p.name}`}
                      disabled={change.isPending} onClick={() => change.mutate({ p, what: 'usage' })} />
                  </span>
                  <span className="ud-switch"><span aria-hidden="true">Location check</span>
                    <button type="button" role="switch" className="rollout-toggle" aria-checked={p.locationCheck} aria-label={`Location check for ${p.name}`}
                      disabled={change.isPending} onClick={() => change.mutate({ p, what: 'location' })} />
                  </span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </SectionCard>

      {open?.locationCheck && accessToken ? <LocationCheckPanel key={`location-${open.userId}`} person={open} accessToken={accessToken} /> : null}
      {open?.enabled && accessToken ? <UsagePersonReport key={open.userId} person={open} accessToken={accessToken} /> : null}
    </section>
  );
}
