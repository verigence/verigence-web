import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import SectionCard from '../../../components/SectionCard';
import {
  addRegisteredLocation, getLocationCheck, removeRegisteredLocation, type LocationCheck, type LocationResult,
} from '../../../services/security/locationCheck';
import type { UsagePerson } from '../../../services/security/usageDetail';
import { formatWhenIst } from '../../announcements/announcementLogic';
import { metresText, parseLatLong } from './usageDetailLogic';

const RESULT: Record<LocationResult, { label: string; tone: string }> = {
  ALLOWED: { label: 'Let in', tone: 'uc01-admin-status--active' },
  RECORDED: { label: 'Let in, only recorded', tone: '' },
  ELSEWHERE: { label: 'Blocked: another location', tone: 'uc01-admin-status--disabled' },
  UNCLEAR: { label: 'Location not clear', tone: 'uc01-admin-status--pending' },
  NO_LOCATION: { label: 'No location given', tone: 'uc01-admin-status--pending' },
};
const RADIUS = [200, 500, 1000, 2000, 5000, 10000];
const messageOf = (error: unknown) => (error instanceof Error && error.message ? error.message : 'Please try again.');
const mapUrl = (latitude: number, longitude: number) => `https://www.google.com/maps?q=${latitude},${longitude}`;

/** Where one person may sign in from, and every check made. */
export default function LocationCheckPanel({ person, accessToken }: { person: UsagePerson; accessToken: string }) {
  const queryClient = useQueryClient();
  const key = ['security', 'location-check', person.userId];
  const [label, setLabel] = useState('');
  const [point, setPoint] = useState('');
  const [radiusM, setRadiusM] = useState(500);
  const [removing, setRemoving] = useState('');
  const check = useQuery({ queryKey: key, queryFn: () => getLocationCheck(accessToken, person.userId), retry: false });
  const saved = (next: LocationCheck) => queryClient.setQueryData(key, next);
  const place = parseLatLong(point);

  const add = useMutation({
    mutationFn: () => addRegisteredLocation(accessToken, person.userId, { label: label.trim(), ...place!, radiusM }),
    onSuccess: (next) => { saved(next); setLabel(''); setPoint(''); },
  });
  const remove = useMutation({
    mutationFn: (id: string) => removeRegisteredLocation(accessToken, person.userId, id),
    onSuccess: (next) => { saved(next); setRemoving(''); },
  });
  const problem = check.error ?? add.error ?? remove.error;
  const locations = check.data?.locations ?? [];
  const attempts = check.data?.attempts ?? [];

  return (
    <SectionCard title={`${person.name}: registered location`} description="Sign-in, reopening and staying signed in work only from these places. From anywhere else: “You are not logging in from your registered location.”">
      {problem ? <div className="uc01-admin-message uc01-admin-message--error" role="alert">{messageOf(problem)}</div> : null}
      {check.isLoading ? <p>Loading…</p> : null}
      {check.data && locations.length === 0 ? (
        <p className="ud-note ud-note--first">No registered location yet, so nothing is blocked. The place of {person.name}’s next sign-in becomes the registered location (within 500 m), and blocking starts from then. You can also add it yourself below.</p>
      ) : null}
      {locations.length > 0 ? (
        <ul className="rollout-people">
          {locations.map((l) => (
            <li key={l.locationId}>
              <span className="rollout-person">
                <strong>{l.label}</strong>
                <small>Within {metresText(l.radiusM)} of <a href={mapUrl(l.latitude, l.longitude)} target="_blank" rel="noreferrer">{l.latitude.toFixed(5)}, {l.longitude.toFixed(5)}</a> · added {formatWhenIst(l.addedAt)}</small>
                {removing === l.locationId && locations.length === 1 ? <small>This is the only location. If you remove it, the place of the next sign-in becomes the registered one.</small> : null}
              </span>
              <span className="rollout-controls">
                {removing === l.locationId ? (
                  <>
                    <button type="button" className="uc01-admin-button" disabled={remove.isPending} onClick={() => setRemoving('')}>Keep</button>
                    <button type="button" className="uc01-admin-button uc01-admin-button--danger-primary" disabled={remove.isPending} onClick={() => remove.mutate(l.locationId)}>Remove</button>
                  </>
                ) : <button type="button" className="uc01-admin-button uc01-admin-button--danger" onClick={() => setRemoving(l.locationId)}>Remove</button>}
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      <form className="ud-filters ud-place" onSubmit={(e) => { e.preventDefault(); if (place && label.trim().length > 1) add.mutate(); }}>
        <label><span>Name of the place</span><input value={label} maxLength={80} placeholder="Office" onChange={(e) => setLabel(e.target.value)} /></label>
        <label><span>Latitude, longitude</span><input value={point} placeholder="30.7046, 76.7179" aria-invalid={Boolean(point) && !place} onChange={(e) => setPoint(e.target.value)} /></label>
        <label><span>Allowed within</span>
          <select value={radiusM} onChange={(e) => setRadiusM(Number(e.target.value))}>{RADIUS.map((r) => <option key={r} value={r}>{metresText(r)}</option>)}</select>
        </label>
        <button type="submit" className="uc01-admin-button uc01-admin-button--primary" disabled={!place || label.trim().length < 2 || add.isPending}>Add location</button>
      </form>
      <p className="ud-role">{point && !place ? 'Enter it as latitude, longitude. ' : ''}In Google Maps, right-click the place and click the numbers to copy them, or use “Use this place” on a check below.</p>

      {attempts.length > 0 ? (
        <div className="uc01-admin-table-wrap ud-scroll">
          <table className="uc01-admin-table">
            <thead><tr><th>When</th><th>Result</th><th>Where</th><th>Right to</th><th>From nearest location</th><th><span className="visually-hidden">Use</span></th></tr></thead>
            <tbody>
              {attempts.map((a, i) => (
                <tr key={`${a.at}-${i}`}>
                  <td data-label="When">{formatWhenIst(a.at)}</td>
                  <td data-label="Result"><span className={`uc01-admin-status ${RESULT[a.result].tone}`}>{RESULT[a.result].label}</span></td>
                  <td data-label="Where">{a.latitude !== null && a.longitude !== null ? <a href={mapUrl(a.latitude, a.longitude)} target="_blank" rel="noreferrer">Open map</a> : '—'}</td>
                  <td data-label="Right to">{metresText(a.accuracyM)}</td>
                  <td data-label="From nearest location">{metresText(a.distanceM)}</td>
                  <td>{a.latitude !== null && a.longitude !== null ? (
                    <div className="uc01-admin-row-actions"><button type="button" className="uc01-admin-button uc01-admin-button--compact" onClick={() => setPoint(`${a.latitude}, ${a.longitude}`)}>Use this place</button></div>
                  ) : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </SectionCard>
  );
}
