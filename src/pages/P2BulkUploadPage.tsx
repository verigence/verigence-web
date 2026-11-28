import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import '../styles/uc03-p2.css';
import '../styles/uc03-p2-workspace.css';
import '../styles/uc03-p2-bulk-upload.css';

import PageHeader from '../components/PageHeader';
import SectionCard from '../components/SectionCard';
import { StoragePutError } from '../features/uc03-p2/workspace/p2Uploader';
import {
  BULK_ACCEPT,
  OUTCOME_LABELS,
  acceptedForBulk,
  bulkContentType,
  completeBulkFile,
  discardBulkUpload,
  dropRows,
  isSameFile,
  listBulkUploads,
  openBulkUpload,
  openFileLabel,
  prepareBulkFiles,
  putToStorage,
  submitBulkUpload,
  type BulkUpload,
  type BulkUploadList,
  type DropRow,
  type PickedFile,
} from '../services/audit-core/uc03BulkUpload';
import { useProjectContextStore } from '../store/projectContextStore';
import { useSessionStore } from '../store/sessionStore';

function sizeLabel(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function when(value: string | null): string {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
    .format(new Date(value));
}

const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`;

/** The "uploaded" call, tried again once: storage can take a moment to show a file just put
 * (Audit Core answers 409 "not reached storage yet"), and a dropped call is not a failed file. */
async function completeWithRetry(call: () => Promise<unknown>, waitMs = 3_000): Promise<void> {
  try {
    await call();
  } catch {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
    await call();
  }
}

const ROW_STATE: Record<DropRow['state'], string> = {
  uploaded: 'Uploaded', missing: 'Not uploaded', ready: 'Ready', uploading: '', failed: 'Failed',
};

/** Where the upload being put together stands, in one sentence the PC cannot misread: how many
 * files are in storage, that nothing is submitted yet, and what to do next (28 Nov 2026: a PC
 * believed 16 files were submitted when none had left the phone). */
export function dropStatus(rows: DropRow[], uploading: boolean): { tone: 'busy' | 'open' | 'ready'; text: string } | null {
  if (!rows.length) return null;
  const uploaded = rows.filter((r) => r.state === 'uploaded').length;
  const toSend = rows.filter((r) => r.state === 'ready' || r.state === 'failed').length;
  const missing = rows.filter((r) => r.state === 'missing').length;
  const count = `${uploaded} of ${files(rows.length)} uploaded.`;
  if (uploading) return { tone: 'busy', text: `Uploading. ${count} Keep this screen open until every file shows Uploaded.` };
  if (uploaded === rows.length) {
    return { tone: 'ready', text: `All ${files(rows.length)} are uploaded. Nothing is submitted yet: tap Submit to send them for processing.` };
  }
  const next = toSend
    ? ` Tap Upload to send the ${toSend === 1 ? 'file' : `${toSend} files`} still to be uploaded.`
    : missing
      ? ` Choose the ${missing === 1 ? 'file' : `${missing} files`} marked Not uploaded again to upload ${missing === 1 ? 'it' : 'them'}.`
      : '';
  return { tone: 'open', text: `${count} Nothing is submitted yet.${next}` };
}

/** Discard, asked twice on the screen itself (no browser dialog). */
function DiscardButton({ disabled, onDiscard }: { disabled: boolean; onDiscard: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="p2w-button p2w-button--ghost" disabled={disabled} onClick={() => setAsking(true)}>
        Discard
      </button>
    );
  }
  return (
    <span className="p2bu-confirm" role="group" aria-label="Discard this upload">
      <span className="p2w-muted">Discard this upload? Its files will not be processed.</span>
      <button type="button" className="p2w-button p2w-button--danger" disabled={disabled}
        onClick={() => { setAsking(false); onDiscard(); }}>
        Yes, discard
      </button>
      <button type="button" className="p2w-button p2w-button--ghost" onClick={() => setAsking(false)}>Keep</button>
    </span>
  );
}

/** One upload and where each of its files went. One left open (an earlier day's, or another
 * outlet's) says which of its files are in storage, and is submitted with those or discarded. */
function BulkResult({ bulk, busy, onSubmit, onDiscard }: {
  bulk: BulkUpload; busy: boolean; onSubmit: (bulk: BulkUpload) => void; onDiscard: (bulk: BulkUpload) => void;
}) {
  const processing = bulk.status === 'SUBMITTED' || bulk.status === 'PROCESSING';
  const open = bulk.status === 'OPEN';
  const uploaded = bulk.uploadedCount ?? bulk.files.filter((f) => f.uploaded).length;
  return (
    <details className="p2bu-result" open={processing || open}>
      <summary>
        <strong>{when(bulk.submittedAtUtc ?? bulk.createdAtUtc)}</strong>
        <span className="p2w-muted"> · {files(bulk.files.length)}</span>
        <span className={`p2bu-status p2bu-status--${processing ? 'busy' : bulk.status === 'DONE' ? 'done' : 'open'}`}>
          {processing ? 'Processing' : bulk.status === 'DONE' ? 'Done' : open ? 'Not submitted' : bulk.status}
        </span>
      </summary>
      {open ? (
        <div className="p2bu-result__open">
          <p className="p2w-muted">
            {uploaded
              ? `${uploaded} of ${files(bulk.files.length)} uploaded, not submitted. Submit to send ${uploaded === 1 ? 'it' : 'them'} for processing${uploaded < bulk.files.length ? '; the files not uploaded are left out' : ''}.`
              : `${bulk.files.length === 1 ? 'This file did not reach' : `None of these ${bulk.files.length} files reached`} Verigence. Discard this upload and upload ${bulk.files.length === 1 ? 'the file' : 'the files'} again.`}
          </p>
          <div className="p2bu-result__actions">
            {uploaded ? (
              <button type="button" className="p2w-button p2w-button--primary" disabled={busy} onClick={() => onSubmit(bulk)}>
                Submit {files(uploaded)}
              </button>
            ) : null}
            <DiscardButton disabled={busy} onDiscard={() => onDiscard(bulk)} />
          </div>
        </div>
      ) : null}
      <div className="p2bu-scroll">
        <table className="p2w-table">
          <thead><tr><th>File</th><th>Result</th><th>Booking</th></tr></thead>
          <tbody>
            {bulk.files.map((f) => {
              const outcome = open ? openFileLabel(f) : (OUTCOME_LABELS[f.outcome] ?? OUTCOME_LABELS.PENDING);
              return (
                <tr key={f.fileId}>
                  <td data-label="File">{f.filename}</td>
                  <td data-label="Result">
                    <span className={`p2bu-chip p2bu-chip--${outcome.tone}${open ? ' p2bu-chip--short' : ''}`}>{outcome.label}</span>
                    {f.detail ? <span className="p2w-muted p2bu-sub">{f.detail}</span> : null}
                  </td>
                  <td data-label="Booking">
                    {f.journeyId && f.outcome !== 'FAILED' ? (
                      <Link className="p2w-link" to={`/p2/journeys/${f.journeyId}/documents`}>{f.journeyReference || 'Open'}</Link>
                    ) : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/**
 * Bulk upload (product owner 2026-11-03): the PC drops all their files for the selected outlet,
 * then submits. Nothing is asked afterwards: each file becomes a new booking, an update to an
 * existing booking, or is set aside as an exact duplicate, and the list below says which.
 *
 * The upload on the server is what this screen works from (product owner 2026-11-28): today's
 * open upload for the outlet is shown again whenever the page is opened, each of its files as
 * Uploaded or Not uploaded; files picked here join it; and it is submitted or discarded from
 * here. Nothing depends on this page having stayed open.
 */
export default function P2BulkUploadPage() {
  const project = useProjectContextStore((s) => s.selectedProject);
  const accessToken = useSessionStore((s) => s.accessToken) ?? undefined;
  const sessionOutletId = useSessionStore((s) => s.outletId);
  const displayName = useSessionStore((s) => s.displayName);
  const tenantId = project?.tenantId;
  const outlets = project?.scope.outlets ?? [];
  const outlet = outlets.find((o) => o.outletId === sessionOutletId) ?? outlets[0];
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [dragging, setDragging] = useState(false);

  const history = useQuery({
    queryKey: ['p2-bulk-uploads', tenantId],
    queryFn: () => listBulkUploads(tenantId!, accessToken),
    enabled: Boolean(tenantId && accessToken),
    refetchInterval: (query) => (query.state.data?.inProgress ? 15_000 : false),
  });
  const items = history.data?.items ?? [];
  // The upload being put together: the one this screen opened, else today's open one for the
  // selected outlet (found again after the page was reopened).
  const active = items.find((b) => b.status === 'OPEN' && (openedId
    ? b.bulkId === openedId
    : Boolean(b.continues) && b.outletId === outlet?.outletId)) ?? null;
  const rows = dropRows(active?.files ?? [], picked);
  const uploaded = rows.filter((r) => r.state === 'uploaded').length;
  const toSend = rows.filter((r) => r.state === 'ready' || r.state === 'failed').length;
  const inFlight = rows.some((r) => r.state === 'uploading');
  const status = dropStatus(rows, inFlight);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['p2-bulk-uploads', tenantId] });
  /** What was just done to an upload is shown at once, before the list is read again (and
   * still if that reading fails): a submitted upload is never shown as "not submitted yet". */
  const settle = (bulkId: string, change: (bulk: BulkUpload) => BulkUpload | null) =>
    queryClient.setQueryData<BulkUploadList>(['p2-bulk-uploads', tenantId], (list) => {
      if (!list) return list;
      const next = list.items.flatMap((b) => {
        if (b.bulkId !== bulkId) return [b];
        const changed = change(b);
        return changed ? [changed] : [];
      });
      return { ...list, items: next, inProgress: next.filter((b) => b.status === 'SUBMITTED' || b.status === 'PROCESSING').length };
    });

  // Leaving in the middle of an upload loses the files not sent yet: the browser asks first.
  useEffect(() => {
    if (!inFlight) return undefined;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [inFlight]);

  function add(list: FileList | File[]) {
    setError(null);
    setSubmitted(false);
    const chosen = Array.from(list);
    const refused = chosen.filter((f) => !acceptedForBulk(f));
    if (refused.length) setError(`${files(refused.length)} left out: only PDF, JPEG and PNG up to 50 MB.`);
    const inStorage = (active?.files ?? []).filter((f) => f.uploaded);
    setPicked((current) => [
      ...current,
      ...chosen.filter(acceptedForBulk)
        .filter((f) => !current.some((c) => c.file.name === f.name && c.file.size === f.size))
        // A file the upload already holds in storage needs nothing: it is not sent again.
        .filter((f) => !inStorage.some((known) => isSameFile(known, f)))
        .map((file) => ({ key: `${file.name}:${file.size}:${file.lastModified}`, file, progress: 0, state: 'waiting' as const })),
    ]);
  }

  async function uploadAll() {
    if (!tenantId || !outlet || busy) return;
    const waiting = picked.filter((p) => p.state === 'waiting' || p.state === 'failed');
    if (!waiting.length) return;
    setBusy(true);
    setError(null);
    // The phone is kept awake while files are sent, where the browser allows it.
    const wake = await navigator.wakeLock?.request('screen').catch(() => null) ?? null;
    try {
      const bulkId = active?.bulkId ?? (await openBulkUpload(tenantId, outlet.outletId, displayName ?? null, accessToken)).bulkId;
      setOpenedId(bulkId);
      let stopped = false;
      for (let i = 0; i < waiting.length && !stopped; i += 20) {
        const chunk = waiting.slice(i, i + 20);
        const prepared = await prepareBulkFiles(tenantId, bulkId, chunk.map((p) => p.file), accessToken);
        for (const [n, item] of prepared.files.entries()) {
          const entry = chunk[n];
          const update = (patch: Partial<PickedFile>) => setPicked((all) => all.map((p) => (p.key === entry.key ? { ...p, ...patch } : p)));
          if (item.alreadyUploaded) {
            // Picked again (a retry, or the page was reopened): the upload already holds it.
            update({ state: 'done', progress: 1, error: undefined, fileId: item.fileId });
            continue;
          }
          update({ state: 'uploading', progress: 0, error: undefined, fileId: item.fileId });
          try {
            if (!item.uploadUrl) throw new Error('The upload link is missing. Try again.');
            await putToStorage(item.uploadUrl, entry.file, bulkContentType(entry.file), (share) => update({ progress: share }));
            await completeWithRetry(() => completeBulkFile(tenantId, bulkId, item.fileId, accessToken));
            update({ state: 'done', progress: 1 });
          } catch (cause) {
            if (cause instanceof StoragePutError && cause.status === 0) {
              // No data moved, or the connection dropped and stayed down: the connection is
              // not carrying the files, so the rest are not tried one by one.
              update({ state: 'waiting', progress: 0 });
              setError('The connection is too slow or was lost, so the upload was stopped. Files already uploaded are kept. '
                + 'Check the connection and tap Upload again.');
              stopped = true;
              break;
            }
            update({ state: 'failed', progress: 0, error: cause instanceof Error ? cause.message : 'Upload failed.' });
          }
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The files could not be uploaded.');
    } finally {
      await wake?.release().catch(() => undefined);
      await refresh();
      setBusy(false);
    }
  }

  async function submit(bulk: BulkUpload) {
    if (!tenantId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await submitBulkUpload(tenantId, bulk.bulkId, accessToken);
      settle(bulk.bulkId, (b) => ({ ...b, status: 'SUBMITTED', continues: false, submittedAtUtc: new Date().toISOString() }));
      if (bulk.bulkId === active?.bulkId) {
        setPicked([]);
        setOpenedId(null);
      }
      setSubmitted(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The bulk upload could not be submitted.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function discard(bulk: BulkUpload) {
    if (!tenantId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await discardBulkUpload(tenantId, bulk.bulkId, accessToken);
      settle(bulk.bulkId, () => null);
      if (bulk.bulkId === active?.bulkId) {
        setPicked([]);
        setOpenedId(null);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The bulk upload could not be discarded.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  const leftOut = rows.length - uploaded;
  // The other uploads: every one but the upload being put together above (an open one that
  // never took a file is nothing to show).
  const earlier = items.filter((b) => b.bulkId !== active?.bulkId && (b.status !== 'OPEN' || b.files.length));

  return (
    <div className="screen-stack p2-screen p2w p2bu">
      <PageHeader
        eyebrow="Booking & Delivery"
        title="Bulk upload"
        description="Drop all the files for your outlet at once, then submit. Each file is placed by the system: a new booking, an update to an existing booking, or delivery documents. Nothing is asked of you afterwards."
      />
      {!outlet ? (
        <SectionCard><p className="p2w-muted">No outlet is mapped to you in this Project.</p></SectionCard>
      ) : (
        <SectionCard>
          <div className="p2w-card__title">
            <h3>Files for {outlet.outletName}</h3>
            <p className="p2w-muted">
              {outlet.dealerName} · {outlet.outletName}. To upload for another outlet, change the outlet in the menu first.
            </p>
          </div>
          {submitted ? (
            <div className="p2bu-notice" role="status">
              Submitted. Your files are being processed — please do not upload new files until they are done.
              Where each file went is listed below.
            </div>
          ) : null}
          <div
            className={`p2bu-drop${dragging ? ' is-dragging' : ''}`}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); add(e.dataTransfer.files); }}
          >
            <p><strong>Drag and drop files here</strong> or</p>
            <button type="button" className="p2w-button p2w-button--secondary" onClick={() => inputRef.current?.click()} disabled={busy}>
              Choose files
            </button>
            <input ref={inputRef} type="file" multiple accept={BULK_ACCEPT} hidden
              onChange={(e) => { if (e.target.files) add(e.target.files); e.target.value = ''; }} />
            <p className="p2w-muted">PDF, JPEG or PNG, up to 50 MB each. Files keep the names you gave them.</p>
          </div>
          {error ? <div className="p2w-alert p2w-alert--error" role="alert">{error}</div> : null}
          {status ? (
            <>
              <div className={`p2bu-progress p2bu-progress--${status.tone}`} role="status">{status.text}</div>
              <ul className="p2bu-files" aria-label="Files of this upload">
                {rows.map((r) => (
                  <li key={r.key} className={`p2bu-file p2bu-file--${r.state}`}>
                    <span className="p2bu-file__name">{r.name}</span>
                    <span className="p2w-muted p2bu-file__size">{sizeLabel(r.sizeBytes)}</span>
                    <span className="p2bu-bar" aria-hidden="true"><span style={{ width: `${Math.round(r.progress * 100)}%` }} /></span>
                    <span className="p2bu-file__state">
                      {r.state === 'uploading' ? `${Math.round(r.progress * 100)}%` : r.state === 'failed' ? (r.error ?? 'Failed') : ROW_STATE[r.state]}
                    </span>
                    {r.pickedKey && !busy ? (
                      <button type="button" className="p2w-link p2bu-file__remove" onClick={() => setPicked((all) => all.filter((x) => x.key !== r.pickedKey))}>Remove</button>
                    ) : <span className="p2bu-file__remove" aria-hidden="true" />}
                  </li>
                ))}
              </ul>
              <div className="p2bu-actions">
                {active ? <DiscardButton disabled={busy} onDiscard={() => void discard(active)} /> : null}
                <span className="p2bu-actions__main">
                  {uploaded && leftOut && !toSend && !inFlight ? (
                    <span className="p2w-muted">The {files(leftOut)} not uploaded will be left out.</span>
                  ) : null}
                  <button type="button" className="p2w-button p2w-button--secondary" onClick={() => void uploadAll()}
                    disabled={busy || !toSend}>
                    {toSend ? `Upload ${files(toSend)}` : 'Upload'}
                  </button>
                  <button type="button" className="p2w-button p2w-button--primary" onClick={() => { if (active) void submit(active); }}
                    disabled={busy || inFlight || !active || !uploaded || toSend > 0}>
                    {uploaded && uploaded < rows.length ? `Submit ${files(uploaded)}` : 'Submit'}
                  </button>
                </span>
              </div>
            </>
          ) : null}
        </SectionCard>
      )}

      <SectionCard>
        <div className="p2w-card__title"><h3>Your bulk uploads</h3></div>
        {history.isLoading ? <p className="p2w-muted">Loading…</p> : null}
        {history.data && !earlier.length
          ? <p className="p2w-muted">{rows.length ? 'No earlier bulk upload.' : 'No bulk upload yet.'}</p> : null}
        {earlier.map((b) => (
          <BulkResult key={b.bulkId} bulk={b} busy={busy} onSubmit={(x) => void submit(x)} onDiscard={(x) => void discard(x)} />
        ))}
      </SectionCard>
    </div>
  );
}
