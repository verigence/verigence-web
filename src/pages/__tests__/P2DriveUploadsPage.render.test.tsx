import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import P2DriveUploadsPage, { RunReportTable } from '../P2DriveUploadsPage';
import {
  clockTime,
  rescanPages,
  storageSize,
  type DriveFreeUp,
  type DriveConnection,
  type DriveFileList,
  type DriveRunList,
  type DriveTotals,
} from '../../services/audit-core/uc03DriveIntake';

const role = vi.hoisted(() => ({ value: 'PC' }));

vi.mock('../../store/projectContextStore', () => {
  const state = () => ({
    selectedProject: { tenantId: 't1', operatingRole: role.value, scope: { outlets: [
      { outletId: 'o1', outletName: 'Cuttack', dealerName: 'Aditya Motors' },
      { outletId: 'o2', outletName: 'Jajpur', dealerName: 'Aditya Motors' }] } },
    projects: [{ tenantId: 't2', operatingRole: 'TL', scope: { outlets: [
      { outletId: 'h1', outletName: 'Patia', dealerName: 'Aditya Hyundai' },
      { outletId: 'h2', outletName: 'Khurda', dealerName: 'Aditya Hyundai' },
      { outletId: 'h3', outletName: 'Rasulgarh', dealerName: 'Utkal Hyundai' }] } }],
  });
  return {
    useProjectContextStore: Object.assign((select: (s: ReturnType<typeof state>) => unknown) => select(state()),
      { getState: state, subscribe: () => () => undefined }),
  };
});
vi.mock('../../store/sessionStore', () => {
  const state = () => ({ accessToken: 'token', outletId: 'o1', displayName: 'Ravi', email: 'ravi@gmail.com' });
  return {
    useSessionStore: Object.assign((select: (s: ReturnType<typeof state>) => unknown) => select(state()),
      { getState: state, subscribe: () => () => undefined }),
  };
});

const totals: DriveTotals = {
  files: 3, documents: 2, photos: 1, taken: 3, duplicates: 0, setAside: 0, failed: 0, waiting: 0, reading: 0,
  newBookings: 2, addedToBookings: 0, keptForReview: 0, pages: 6, pagesRead: 5, pagesToRescan: 1, pagesReading: 0,
  manualVerificationTasks: 2,
};
const connection: DriveConnection = {
  configured: true, connected: true, status: 'CONNECTED', account: 'project@example.com',
  folderUrl: 'https://drive.google.com/drive/folders/root', retentionDays: 30, lastCheckedAtUtc: '2026-11-12T06:00:00Z',
  problem: null, canConnect: false, canRun: true, waitingByOutlet: { o1: 2, o2: 5 }, waiting: 7,
};
const runs: DriveRunList = {
  inProgress: 0,
  items: [{
    runId: 'r1', trigger: 'PC_SUBMIT', mode: 'NOW', status: 'DONE', requestedBy: 'pc1', requestedByRole: 'PC',
    requestedByName: 'Ravi', dealerId: null, outletId: 'o1', date: null, summary: { totals }, detail: null,
    requestedAtUtc: '2026-11-12T06:05:00Z', startedAtUtc: '2026-11-12T06:05:10Z', finishedAtUtc: '2026-11-12T06:20:00Z',
  }],
};
const waiting: DriveFileList = {
  date: '2026-11-12', totals,
  files: [
    { outletId: 'o1', customerFolder: 'Akansh-456909', bookingNumber: '456909', journeyId: null, journeyReference: null,
      filename: 'docket.pdf', kind: 'DOCUMENT', state: 'WAITING', detail: null, uploadDate: '2026-11-12', seenAtUtc: null,
      pages: 0, pagesRead: 0, rescan: [] },
    { outletId: 'o2', customerFolder: 'Bimal-778899', bookingNumber: '778899', journeyId: null, journeyReference: null,
      filename: 'other outlet.pdf', kind: 'DOCUMENT', state: 'WAITING', detail: null, uploadDate: '2026-11-12', seenAtUtc: null,
      pages: 0, pagesRead: 0, rescan: [] },
  ],
};

const freeUp: DriveFreeUp = {
  connected: true, account: 'project@example.com',
  mine: {
    googleEmail: 'ravi@gmail.com', files: 2, bytes: 3 * 1024 ** 2, notYet: { files: 1, bytes: 1024 ** 2 },
    lastCheckedAtUtc: '2026-11-26T04:00:00Z',
    items: [
      { fileName: 'docket.pdf', kind: 'DOCUMENT', customerFolder: 'Bimal-778899', bytes: 2 * 1024 ** 2, uploadDate: '2026-11-20',
        takenAtUtc: '2026-11-20T15:40:00Z', url: 'https://drive.google.com/file/d/d1/view' },
      { fileName: 'car.jpg', kind: 'PHOTO', customerFolder: 'Bimal-778899', bytes: 1024 ** 2, uploadDate: '2026-11-20',
        takenAtUtc: '2026-11-20T15:40:00Z', url: 'https://drive.google.com/file/d/d2/view' },
    ],
  },
  myLink: { status: 'NOT_LINKED', googleEmail: null, linkedAtUtc: null, problem: null, otherAccount: null,
    handedOver: { files: 0, bytes: 0 } },
};

function renderStorage(data: DriveFreeUp): string {
  const client = new QueryClient();
  client.setQueryData(['p2-drive-connection', 't1'], connection);
  client.setQueryData(['p2-drive-runs', 't1'], runs);
  client.setQueryData(['p2-drive-waiting', 't1'], waiting);
  client.setQueryData(['p2-drive-free-up', 't1', ''], data);
  return renderToString(
    <QueryClientProvider client={client}><MemoryRouter initialEntries={['/p2/drive-uploads?view=storage']}><P2DriveUploadsPage /></MemoryRouter></QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}

function renderAt(at: string, link: DriveConnection): string {
  return render(link, at);
}

function render(link: DriveConnection = connection, at = '/p2/drive-uploads'): string {
  const client = new QueryClient();
  client.setQueryData(['p2-drive-connection', 't1'], link);
  client.setQueryData(['p2-drive-runs', 't1'], runs);
  client.setQueryData(['p2-drive-waiting', 't1'], waiting);
  client.setQueryData(['p2-drive-free-up', 't1', ''], freeUp);
  return renderToString(
    <QueryClientProvider client={client}><MemoryRouter initialEntries={[at]}><P2DriveUploadsPage /></MemoryRouter></QueryClientProvider>,
  ).replaceAll('<!-- -->', '');
}

describe('Drive uploads page', () => {
  it('lets a PC submit their outlet and shows only its waiting files', () => {
    role.value = 'PC';
    const html = render();
    expect(html).toContain('Connected as <strong>project@example.com</strong>');
    expect(html).toContain('Submit for Cuttack');
    expect(html).toContain('2 files waiting in Drive for this outlet');
    expect(html).toContain('Submit Drive uploads');
    expect(html).not.toContain('Take files now');
    // The runs table (2026-11-13 redesign): the run's files, pages read and pages to scan again.
    expect(html).toContain('data-label="Files">3</td>');
    expect(html).toMatch(/data-label="Pages read">5(<!-- -->)? \/ (<!-- -->)?6<\/td>/);
    expect(html).toContain('Files are taken at 9:00 pm every day');
    // Waiting in Drive is its own view, the PC's outlet only.
    const waitingView = render(connection, '/p2/drive-uploads?view=waiting');
    expect(waitingView).toContain('Akansh-456909');
    expect(waitingView).not.toContain('other outlet.pdf');
  });

  it('offers a search by customer name or OTF number, its results every customer found', () => {
    role.value = 'PC';
    expect(render()).toContain('placeholder="Search by customer name or OTF number"');
    const customers = [
      { outletId: 'o1', outletName: 'Cuttack', dealerName: 'Aditya Motors', customerFolder: 'Prabodh Kumar Dash-456909',
        bookingNumber: '456909', journeyId: 'j1', journeyReference: 'ADI-CT-261101-004', pages: 2, pagesRead: 2,
        pagesToRescan: 0, manualVerificationTasks: 0,
        files: [{ filename: 'docket.pdf', kind: 'DOCUMENT' as const, state: 'ADDED_TO_BOOKING' as const, detail: null,
          uploadDate: '2026-11-03', seenAtUtc: null, pages: 2, pagesRead: 2, rescan: [] }] },
    ];
    const html = renderToString(
      <MemoryRouter><RunReportTable customers={customers} initialFilter="all" /></MemoryRouter>,
    ).replaceAll('<!-- -->', '');
    expect(html).toContain('Prabodh Kumar Dash-456909');
    expect(html).toContain('ADI-CT-261101-004');
    expect(html).toContain('docket.pdf');
  });

  it('lets a Team Lead take a day’s files for an outlet or all of theirs', () => {
    role.value = 'TL';
    const html = render();
    expect(html).toContain('Take files now');
    expect(html).toContain('7 files waiting in Drive across your outlets');
    expect(html).toContain('All my outlets');
    expect(render(connection, '/p2/drive-uploads?view=waiting')).toContain('other outlet.pdf');
    expect(html).not.toContain('Submit Drive uploads');
  });

  it('offers the connection to an administrator only', () => {
    role.value = 'TL';
    const off = { ...connection, connected: false, status: 'NOT_CONNECTED' as const, account: null };
    expect(render(off)).toContain('not connected yet');
    expect(render(off)).not.toContain('Connect Google Drive');
    expect(render({ ...off, canConnect: true })).toContain('Connect Google Drive');
  });

  it('shows the Project’s own run time and gives an administrator the settings', () => {
    role.value = 'TL';
    expect(render({ ...connection, dailyRunTime: '18:30' })).toContain('Files are taken at 6:30 pm every day');
    expect(render({ ...connection, dailyRunEnabled: false })).toContain('The daily run is off');
    expect(render(connection, '/p2/drive-uploads?view=setup')).not.toContain('Save settings');
    const admin = renderAt('/p2/drive-uploads?view=setup', { ...connection, canConnect: true, dailyRunTime: '18:30', dailyRunEnabled: true, outletIds: ['o1'],
      outlets: [
        { dealerId: 'd1', dealerName: 'Aditya Motors', outletId: 'o1', outletName: 'Cuttack', pcs: 2, usesDrive: true },
        { dealerId: 'd1', dealerName: 'Aditya Motors', outletId: 'o3', outletName: 'Puri', pcs: 0, usesDrive: false }] });
    expect(admin).toContain('Save settings');
    expect(admin).toContain('Take files every day at');
    expect(admin).toContain('Puri<span class="p2w-muted"> · no PC mapped</span>');
    expect(clockTime('00:05')).toBe('12:05 am');
    expect(clockTime(undefined)).toBe('9:00 pm');
  });

  it('says which Project the answer from Google is about', () => {
    role.value = 'TL';
    const own = render(connection, '/p2/drive-uploads?drive=connected&project=t1');
    expect(own).toContain('Google Drive is connected.');
    expect(own).not.toContain('This page shows');
    const other = render(connection, '/p2/drive-uploads?drive=connected&project=t2');
    expect(other).toContain('<strong>Aditya Hyundai, Utkal Hyundai:</strong> Google Drive is connected.');
    expect(other).toContain('This page shows a different Project');
    expect(other).toContain('Open that Project');
    expect(render(connection, '/p2/drive-uploads?drive=connected&project=t9')).toContain('<strong>Another Project:</strong>');
  });

  it('gives a PC the folders of their outlets in their own Google account', () => {
    role.value = 'PC';
    const folder = { outletId: 'o1', outletName: 'Cuttack', dealerName: 'Aditya Motors',
      url: 'https://drive.google.com/drive/folders/f1', problem: null };
    const before = renderAt('/p2/drive-uploads?view=setup', { ...connection, myAccess: { googleEmail: null, folders: [{ ...folder, shared: false }] } });
    expect(before).toContain('Get my Drive folders');
    expect(before).toContain('shared with your Google account ravi@gmail.com');
    expect(before).not.toContain('Open the Project’s folder');
    const after = renderAt('/p2/drive-uploads?view=setup', { ...connection, myAccess: { googleEmail: 'ravi@gmail.com', folders: [{ ...folder, shared: true }] } });
    expect(after).toContain('href="https://drive.google.com/drive/folders/f1"');
    expect(after).not.toContain('Get my Drive folders');
    role.value = 'TL';
    const admin = renderAt('/p2/drive-uploads?view=setup', { ...connection, canConnect: true, people: [
      { actorId: 'a1', name: 'Ravi', googleEmail: 'ravi@gmail.com', folders: [{ ...folder, shared: true }] },
      { actorId: 'a2', name: 'Sita', googleEmail: null, folders: [{ ...folder, shared: false }] }] });
    expect(admin).toContain('1 of 2 have their folders');
    expect(admin).toContain('Open the Project’s folder');
  });

  it('lets a PC connect their Google account and free up their storage from Verigence', () => {
    role.value = 'PC';
    const html = render(connection, '/p2/drive-uploads?view=storage');
    expect(html).toContain('Free up Google storage');
    expect(html).toContain('Connect my Google account');
    expect(html).toContain('the files stay in the same folders, and your storage is freed');
    expect(html).toContain('3 MB');
    expect(html).toContain('2 files taken by Verigence, still in your storage');
    expect(html).toContain('href="https://drive.google.com/file/d/d1/view"');
    expect(html).toContain('Bimal-778899');
    expect(html).not.toContain('Move to bin');
    const linked = renderStorage({ ...freeUp, myLink: { ...freeUp.myLink!, status: 'LINKED', googleEmail: 'ravi@gmail.com',
      handedOver: { files: 404, bytes: 3.4 * 1024 ** 3 } } });
    expect(linked).toContain('connected as ravi@gmail.com');
    expect(linked).toContain('404 files (3.4 GB)');
    expect(linked).toContain('Free up my storage now');
    expect(linked).not.toContain('Connect my Google account');
    expect(storageSize(3.4 * 1024 ** 3)).toBe('3.4 GB');
    expect(storageSize(40 * 1024)).toBe('40 KB');
  });

  it('names the pages to scan again', () => {
    expect(rescanPages({ pages: [3], reason: 'blurred', code: null })).toBe('page 3');
    expect(rescanPages({ pages: [2, 5], reason: 'faded', code: null })).toBe('pages 2, 5');
    expect(rescanPages({ pages: [], reason: 'not split', code: null })).toBe('the whole file');
  });
});

describe('freeUpResult', () => {
  it('says so when Google refused every file, instead of "nothing to move"', async () => {
    const { freeUpResult } = await import('../P2DriveUploadsPage');
    expect(() => freeUpResult(0, 0, 20)).toThrow(/Google did not allow 20 files/);
    expect(freeUpResult(0, 0, 0)).toMatch(/Nothing to move right now/);
    expect(freeUpResult(3, 2048, 0)).toMatch(/^Done: 3 files/);
    expect(freeUpResult(3, 2048, 2)).toMatch(/2 files could not be moved/);
  });
});
