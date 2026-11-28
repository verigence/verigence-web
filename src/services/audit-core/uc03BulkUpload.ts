import { BULK_PUT_STALL_MS, xhrPut } from '../../features/uc03-p2/workspace/p2Uploader';
import { auditCoreRequest } from './client';

/**
 * Bulk upload of journey files (product owner 2026-11-03). The PC drops many files for the
 * selected outlet; each goes straight to storage under dealership / outlet / day, with the name
 * the PC gave it, and nothing is processed until Submit. Then every file becomes a new booking,
 * an update to an existing booking, or is set aside as an exact duplicate -- nothing is asked of
 * the PC. Audit Core /p2/v1/tenants/{t}/bulk-uploads.
 *
 * An open bulk upload on the server is what the screen works from (product owner 2026-11-28,
 * "these are very normal scenarios ... make it stable": 16 files picked on a weak connection,
 * none reached storage, the page reopened, and the upload was left "Not submitted" with every
 * file "Waiting" and no way on). Each file says whether it is in storage (`uploaded`), the
 * upload says how many are (`uploadedCount`) and whether today's files go on with it
 * (`continues`); an open one is submitted with what it holds or discarded.
 */

export type BulkFileOutcome =
  | 'PENDING' | 'EXACT_DUPLICATE' | 'READING' | 'NEW_BOOKING' | 'ADDED_TO_BOOKING' | 'KEPT_FOR_REVIEW' | 'FAILED'
  | 'REPLACED';

export type BulkFile = {
  fileId: string;
  filename: string;
  sizeBytes: number;
  uploaded: boolean;
  outcome: BulkFileOutcome;
  journeyId: string | null;
  journeyReference: string | null;
  detail: string | null;
};

export type BulkUpload = {
  bulkId: string;
  outletId: string;
  dealerId: string;
  status: 'OPEN' | 'SUBMITTED' | 'PROCESSING' | 'DONE' | 'FAILED' | 'DISCARDED';
  folder: string;
  fileCount: number;
  /** WEB (this screen) or DRIVE (taken from Google Drive). */
  source?: 'WEB' | 'DRIVE';
  /** The open upload that today's files for its outlet go on with. */
  continues?: boolean;
  /** Its files that are in storage. */
  uploadedCount?: number;
  summary: Partial<Record<BulkFileOutcome, number>>;
  createdAtUtc: string | null;
  submittedAtUtc: string | null;
  finishedAtUtc: string | null;
  files: BulkFile[];
};

export type BulkUploadList = { items: BulkUpload[]; inProgress: number; multiOutlet: boolean };

/** ``alreadyUploaded``: the drop already holds this file (picked again after a retry or a page
 * reload) -- nothing to put; else ``uploadUrl`` is where to put it, the file's own record. */
export type PreparedBulkFile = {
  fileId: string; filename: string; objectKey: string; contentType: string;
  alreadyUploaded?: boolean; uploadUrl: string | null;
};

const base = (tenantId: string) => `/p2/v1/tenants/${encodeURIComponent(tenantId)}/bulk-uploads`;

export function listBulkUploads(tenantId: string, accessToken?: string, limit = 10) {
  return auditCoreRequest<BulkUploadList>(`${base(tenantId)}?limit=${limit}`, { accessToken, cache: 'no-store' });
}

export function openBulkUpload(tenantId: string, outletId: string, createdByName: string | null, accessToken?: string) {
  return auditCoreRequest<BulkUpload>(base(tenantId), {
    method: 'POST', accessToken, body: JSON.stringify({ outletId, createdByName }),
  });
}

export function prepareBulkFiles(tenantId: string, bulkId: string, files: File[], accessToken?: string) {
  return auditCoreRequest<{ bulkId: string; files: PreparedBulkFile[] }>(
    `${base(tenantId)}/${encodeURIComponent(bulkId)}/files`,
    {
      method: 'POST', accessToken,
      body: JSON.stringify({ files: files.map((f) => ({ filename: f.name, contentType: bulkContentType(f), sizeBytes: f.size })) }),
    },
  );
}

export function completeBulkFile(tenantId: string, bulkId: string, fileId: string, accessToken?: string) {
  return auditCoreRequest<BulkFile>(
    `${base(tenantId)}/${encodeURIComponent(bulkId)}/files/${encodeURIComponent(fileId)}/complete`,
    { method: 'POST', accessToken },
  );
}

export function submitBulkUpload(tenantId: string, bulkId: string, accessToken?: string) {
  return auditCoreRequest<BulkUpload>(`${base(tenantId)}/${encodeURIComponent(bulkId)}/submit`, { method: 'POST', accessToken });
}

/** Drop an open bulk upload that was never submitted: it is no longer listed. */
export function discardBulkUpload(tenantId: string, bulkId: string, accessToken?: string) {
  return auditCoreRequest<{ bulkId: string; status: string }>(
    `${base(tenantId)}/${encodeURIComponent(bulkId)}/discard`, { method: 'POST', accessToken },
  );
}

/** The file straight into storage, with its progress (0..1); a passing storage fault or a
 * dropped connection is retried (xhrPut). A transfer in which no data moves for a minute is
 * stopped and reported (StorageStalledError), not left for ten minutes. */
export function putToStorage(url: string, file: File, contentType: string, onProgress?: (share: number) => void): Promise<void> {
  return xhrPut(url, { 'Content-Type': contentType }, file, (share) => onProgress?.(share), BULK_PUT_STALL_MS);
}

export const BULK_ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

export function bulkContentType(file: File): string {
  const type = (file.type || '').toLowerCase();
  if (type === 'application/pdf' || type === 'image/jpeg' || type === 'image/png') return type;
  const name = file.name.toLowerCase();
  if (name.endsWith('.pdf')) return 'application/pdf';
  if (name.endsWith('.png')) return 'image/png';
  if (name.endsWith('.jpg') || name.endsWith('.jpeg')) return 'image/jpeg';
  return type || 'application/octet-stream';
}

export function acceptedForBulk(file: File): boolean {
  return ['application/pdf', 'image/jpeg', 'image/png'].includes(bulkContentType(file)) && file.size <= 50 * 1024 * 1024;
}

export const OUTCOME_LABELS: Record<BulkFileOutcome, { label: string; tone: 'ok' | 'warn' | 'bad' | 'open' }> = {
  PENDING: { label: 'Waiting', tone: 'open' },
  READING: { label: 'Being read', tone: 'open' },
  EXACT_DUPLICATE: { label: 'Exact duplicate — not read', tone: 'warn' },
  NEW_BOOKING: { label: 'New booking', tone: 'ok' },
  ADDED_TO_BOOKING: { label: 'Added to booking', tone: 'ok' },
  KEPT_FOR_REVIEW: { label: 'Kept for review', tone: 'warn' },
  FAILED: { label: 'Failed', tone: 'bad' },
  REPLACED: { label: 'Uploaded again', tone: 'ok' },
};

/** What an open (not submitted) upload says of a file: only whether it is in storage. */
export function openFileLabel(file: Pick<BulkFile, 'uploaded'>): { label: string; tone: 'ok' | 'bad' } {
  return file.uploaded ? { label: 'Uploaded', tone: 'ok' } : { label: 'Not uploaded', tone: 'bad' };
}

/** The file's own name as the server keeps it (uc03_p2_bulk_upload.plain_name): no folder
 * part, nothing a storage name cannot hold. */
export function plainName(filename: string): string {
  const last = String(filename ?? '').replace(/\\/g, '/').split('/').pop() ?? '';
  const name = Array.from(last).filter((ch) => ch >= ' ' && !'"<>|?*'.includes(ch)).join('').trim();
  return name.slice(0, 240) || 'document';
}

/** `scan (2).pdf` -> `scan.pdf`: the name before the server numbered a second file of it. */
export function unnumbered(name: string): string {
  return String(name ?? '').replace(/ \(\d+\)(\.[^.]*)?$/, (_match, ext?: string) => ext ?? '');
}

/** Is this picked file the one the upload already has a record of? The same name (numbered or
 * not) and the same size, as the server decides it (_same_file_earlier). */
export function isSameFile(known: Pick<BulkFile, 'filename' | 'sizeBytes'>, file: { name: string; size: number }): boolean {
  return known.sizeBytes === file.size && unnumbered(known.filename) === unnumbered(plainName(file.name));
}

export type PickedFile = {
  key: string; file: File; progress: number; state: 'waiting' | 'uploading' | 'done' | 'failed';
  error?: string; fileId?: string;
};

/** One line of the upload being put together: a file the upload already holds, a file picked
 * on this screen, or both (the same file). */
export type DropRow = {
  key: string; name: string; sizeBytes: number; progress: number; error?: string;
  /** uploaded: in storage. missing: the upload has its record but the file never arrived and
   * is not picked here. ready / uploading / failed: picked here, not in storage yet. */
  state: 'uploaded' | 'missing' | 'ready' | 'uploading' | 'failed';
  /** The picked file behind it, when it can still be removed from the list. */
  pickedKey?: string;
};

/** The open upload's own files first (in its order), each with the picked file that is the
 * same one; then the files picked here that it does not know yet. */
export function dropRows(known: BulkFile[], picked: PickedFile[]): DropRow[] {
  const used = new Set<string>();
  const rows: DropRow[] = known.map((f) => {
    const mine = picked.find((p) => !used.has(p.key) && (p.fileId ? p.fileId === f.fileId : isSameFile(f, p.file)));
    if (mine) used.add(mine.key);
    if (f.uploaded || mine?.state === 'done') {
      return { key: f.fileId, name: f.filename, sizeBytes: f.sizeBytes, progress: 1, state: 'uploaded' };
    }
    if (!mine) return { key: f.fileId, name: f.filename, sizeBytes: f.sizeBytes, progress: 0, state: 'missing' };
    return {
      key: f.fileId, name: f.filename, sizeBytes: f.sizeBytes, progress: mine.progress, error: mine.error,
      state: mine.state === 'waiting' ? 'ready' : mine.state,
    };
  });
  for (const p of picked) {
    if (used.has(p.key)) continue;
    rows.push({
      key: p.key, name: p.file.name, sizeBytes: p.file.size, progress: p.progress, error: p.error,
      state: p.state === 'done' ? 'uploaded' : p.state === 'waiting' ? 'ready' : p.state,
      pickedKey: p.state === 'waiting' && !p.fileId ? p.key : undefined,
    });
  }
  return rows;
}

export function bulkInProgress(list: BulkUploadList | undefined): boolean {
  return Boolean(list && list.inProgress > 0);
}
