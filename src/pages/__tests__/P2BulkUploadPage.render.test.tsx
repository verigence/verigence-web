import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import P2BulkUploadPage, { dropStatus } from '../P2BulkUploadPage';
import {
  dropRows, isSameFile, plainName, unnumbered,
  type BulkFile, type BulkUpload, type BulkUploadList, type PickedFile,
} from '../../services/audit-core/uc03BulkUpload';

vi.mock('../../store/projectContextStore', () => {
  const state = () => ({
    selectedProject: { tenantId: 't1', operatingRole: 'PC', scope: { outlets: [
      { outletId: 'o1', outletName: 'Rasulgarh', dealerName: 'Adishakti' },
      { outletId: 'o2', outletName: 'Patia', dealerName: 'Adishakti' }] } },
    projects: [],
  });
  return {
    useProjectContextStore: Object.assign((select: (s: ReturnType<typeof state>) => unknown) => select(state()),
      { getState: state, subscribe: () => () => undefined }),
  };
});
vi.mock('../../store/sessionStore', () => {
  const state = () => ({ accessToken: 'token', outletId: 'o2', displayName: 'Ravi' });
  return {
    useSessionStore: Object.assign((select: (s: ReturnType<typeof state>) => unknown) => select(state()),
      { getState: state, subscribe: () => () => undefined }),
  };
});

const list: BulkUploadList = {
  inProgress: 1, multiOutlet: true,
  items: [{
    bulkId: 'b1', outletId: 'o2', dealerId: 'd1', status: 'PROCESSING', folder: 'p2-bulk/t1/Adishakti/Patia/2026-11-03',
    fileCount: 3, summary: {}, createdAtUtc: '2026-11-03T04:00:00Z', submittedAtUtc: '2026-11-03T04:05:00Z', finishedAtUtc: null,
    files: [
      { fileId: 'f1', filename: 'Asha Das delivery.pdf', sizeBytes: 100, uploaded: true, outcome: 'ADDED_TO_BOOKING',
        journeyId: 'j1', journeyReference: 'ADI-PA-261101-004', detail: 'Added to ADI-PA-261101-004: tax invoice tally' },
      { fileId: 'f2', filename: 'again.pdf', sizeBytes: 100, uploaded: true, outcome: 'EXACT_DUPLICATE',
        journeyId: 'j2', journeyReference: 'ADI-PA-261030-001', detail: null },
      { fileId: 'f3', filename: 'IMG_0042.pdf', sizeBytes: 100, uploaded: true, outcome: 'READING',
        journeyId: 'j3', journeyReference: null, detail: null },
    ],
  }],
};

function render(data: BulkUploadList = list): string {
  const client = new QueryClient();
  client.setQueryData(['p2-bulk-uploads', 't1'], data);
  return renderToString(
    <QueryClientProvider client={client}><MemoryRouter><P2BulkUploadPage /></MemoryRouter></QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}

describe('Bulk upload page', () => {
  it('uploads for the selected outlet and lists where each file went', () => {
    const html = render();
    expect(html).toContain('Files for Patia');
    expect(html).toContain('Drag and drop files here');
    expect(html).toContain('Processing');
    expect(html).toContain('Added to booking');
    expect(html).toContain('Exact duplicate — not read');
    expect(html).toContain('Being read');
    expect(html).toContain('href="/p2/journeys/j1/documents"');
  });
});

// Product owner, 28 Nov 2026 (bodhisundar2003, Aditya Motors - Cuttack): 16 files picked on a weak
// connection, none reached storage, the page reopened, and the upload was left "Not submitted"
// with every file "Waiting" and no way on. The upload on the server is what the screen works from.

const known = (fileId: string, filename: string, uploaded: boolean, sizeBytes = 100): BulkFile => ({
  fileId, filename, sizeBytes, uploaded, outcome: 'PENDING', journeyId: null, journeyReference: null, detail: null,
});

const open = (over: Partial<BulkUpload>): BulkUpload => ({
  bulkId: 'open-1', outletId: 'o2', dealerId: 'd1', status: 'OPEN', folder: 'p2-bulk/t1/Adishakti/Patia/2026-11-28',
  fileCount: 0, summary: {}, createdAtUtc: '2026-11-28T11:18:17Z', submittedAtUtc: null, finishedAtUtc: null,
  source: 'WEB', continues: true, uploadedCount: 0, files: [], ...over,
});

const pick = (name: string, size: number, over: Partial<PickedFile> = {}): PickedFile => ({
  key: `${name}:${size}`, file: { name, size } as unknown as File, progress: 0, state: 'waiting', ...over,
});

describe('An open bulk upload, after the page is opened again', () => {
  it("today's open upload is shown with what it holds, and can be submitted or discarded", () => {
    const html = render({ inProgress: 0, multiOutlet: false, items: [open({
      uploadedCount: 1,
      files: [known('f1', 'Anath Palei Booking .pdf', true), known('f2', 'Anshuman Dash Booking .pdf', false)],
    })] });
    expect(html).toContain('1 of 2 files uploaded. Nothing is submitted yet.');
    expect(html).toContain('Choose the file marked Not uploaded again to upload it.');
    expect(html).toContain('p2bu-file--uploaded');
    expect(html).toContain('p2bu-file--missing');
    expect(html).toContain('Submit 1 file');
    expect(html).toContain('The 1 file not uploaded will be left out.');
    expect(html).toContain('Discard');
    expect(html).not.toContain('Waiting');
    expect(html).toContain('No earlier bulk upload.');   // it is not listed a second time below
  });

  it('none of its files arrived: it says so, and there is nothing to submit', () => {
    const html = render({ inProgress: 0, multiOutlet: false, items: [open({
      files: [known('f1', 'Anath Palei Booking .pdf', false), known('f2', 'Anshuman Dash Booking .pdf', false)],
    })] });
    expect(html).toContain('0 of 2 files uploaded. Nothing is submitted yet.');
    expect(html).toContain('Choose the 2 files marked Not uploaded again to upload them.');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Submit<\/button>/);
  });

  it("an earlier day's open upload is listed as not submitted, each file uploaded or not", () => {
    const html = render({ inProgress: 0, multiOutlet: false, items: [open({
      bulkId: 'open-old', continues: false, uploadedCount: 1, createdAtUtc: '2026-11-27T11:18:17Z',
      files: [known('f1', 'left one.pdf', true), known('f2', 'left two.pdf', false)],
    })] });
    expect(html).toContain('Not submitted');
    expect(html).toContain('1 of 2 files uploaded, not submitted.');
    expect(html).toContain('Submit 1 file');
    expect(html).toContain('p2bu-chip--ok p2bu-chip--short">Uploaded');
    expect(html).toContain('p2bu-chip--bad p2bu-chip--short">Not uploaded');
    expect(html).not.toContain('Waiting');
    expect(html).not.toContain('p2bu-progress');           // not the upload being put together
  });

  it('an earlier open upload with nothing in storage can only be discarded', () => {
    const html = render({ inProgress: 0, multiOutlet: false, items: [open({
      bulkId: 'open-old', continues: false, files: [known('f1', 'left one.pdf', false)],
    })] });
    expect(html).toContain('This file did not reach Verigence. Discard this upload and upload the file again.');
    expect(html).not.toContain('Submit 1 file');
    expect(html).toContain('Discard');
  });
});

describe('The lines of the upload being put together', () => {
  it('a file picked again is the one the upload already has a record of', () => {
    expect(plainName('C:\\scans\\Asha "Das".pdf')).toBe('Asha Das.pdf');
    expect(unnumbered('scan (2).pdf')).toBe('scan.pdf');
    expect(isSameFile(known('f1', 'scan (2).pdf', false, 10), { name: 'scan.pdf', size: 10 })).toBe(true);
    expect(isSameFile(known('f1', 'scan.pdf', false, 10), { name: 'scan.pdf', size: 11 })).toBe(false);
  });

  it('joins what the upload holds with what is picked here, one line a file', () => {
    const rows = dropRows(
      [known('f1', 'a.pdf', true, 1), known('f2', 'b.pdf', false, 2), known('f3', 'c.pdf', false, 3)],
      [pick('b.pdf', 2), pick('d.pdf', 4), pick('e.pdf', 5, { state: 'uploading', progress: 0.4, fileId: 'f9' })],
    );
    expect(rows.map((r) => [r.name, r.state])).toEqual([
      ['a.pdf', 'uploaded'], ['b.pdf', 'ready'], ['c.pdf', 'missing'], ['d.pdf', 'ready'], ['e.pdf', 'uploading'],
    ]);
    // Only a file the upload does not know yet can still be taken off the list.
    expect(rows.map((r) => Boolean(r.pickedKey))).toEqual([false, false, false, true, false]);
  });

  it('says where the upload stands and what to do next', () => {
    const rows = (states: Array<'uploaded' | 'missing' | 'ready' | 'uploading' | 'failed'>) =>
      states.map((state, n) => ({ key: String(n), name: `${n}.pdf`, sizeBytes: 1, progress: 0, state }));
    expect(dropStatus([], false)).toBeNull();
    expect(dropStatus(rows(['ready', 'ready']), false)?.text)
      .toBe('0 of 2 files uploaded. Nothing is submitted yet. Tap Upload to send the 2 files still to be uploaded.');
    expect(dropStatus(rows(['uploaded', 'uploading']), true)?.text)
      .toBe('Uploading. 1 of 2 files uploaded. Keep this screen open until every file shows Uploaded.');
    expect(dropStatus(rows(['uploaded', 'uploaded']), false))
      .toEqual({ tone: 'ready', text: 'All 2 files are uploaded. Nothing is submitted yet: tap Submit to send them for processing.' });
  });
});
