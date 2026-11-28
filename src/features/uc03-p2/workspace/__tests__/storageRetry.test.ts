import { describe, expect, it, vi } from 'vitest';

import { StoragePutError, isRetryableStorageError, withStorageRetry } from '../p2Uploader';

const noWait = () => Promise.resolve();

describe('storage PUT retry (24 Nov 2026: "Upload was rejected by storage (HTTP 500)")', () => {
  it('a passing storage fault is tried again and the upload goes through', async () => {
    const attempt = vi.fn()
      .mockRejectedValueOnce(new StoragePutError('Upload was rejected by storage (HTTP 500).', 500))
      .mockResolvedValueOnce(undefined);
    await expect(withStorageRetry(attempt, [1, 1], noWait)).resolves.toBeUndefined();
    expect(attempt).toHaveBeenCalledTimes(2);
  });

  it('a dropped connection is tried again', async () => {
    const attempt = vi.fn()
      .mockRejectedValueOnce(new StoragePutError('Upload failed. Check the connection and retry.', 0))
      .mockRejectedValueOnce(new StoragePutError('Upload was rejected by storage (HTTP 503).', 503))
      .mockResolvedValueOnce(undefined);
    await expect(withStorageRetry(attempt, [1, 1], noWait)).resolves.toBeUndefined();
    expect(attempt).toHaveBeenCalledTimes(3);
  });

  it('after the last attempt the PC sees the last error', async () => {
    const attempt = vi.fn().mockRejectedValue(new StoragePutError('Upload was rejected by storage (HTTP 500).', 500));
    await expect(withStorageRetry(attempt, [1, 1], noWait)).rejects.toThrow('HTTP 500');
    expect(attempt).toHaveBeenCalledTimes(3);
  });

  it('a refusal (expired or wrong link) is not tried again', async () => {
    const attempt = vi.fn().mockRejectedValue(new StoragePutError('Upload was rejected by storage (HTTP 403).', 403));
    await expect(withStorageRetry(attempt, [1, 1], noWait)).rejects.toThrow('HTTP 403');
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(isRetryableStorageError(new Error('Upload timed out.'))).toBe(false);
    expect(isRetryableStorageError(new StoragePutError('x', 429))).toBe(true);
  });
});

/** A stand-in for the browser's XMLHttpRequest: the test moves the data and the clock. */
class FakeXhr {
  static last: FakeXhr;
  upload: { onprogress: ((event: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  status = 0;
  timeout = 0;
  aborted = false;
  constructor() { FakeXhr.last = this; }
  open() { /* nothing to do */ }
  setRequestHeader() { /* nothing to do */ }
  send() { /* the test moves the data */ }
  abort() { this.aborted = true; this.onabort?.(); }
  move(loaded: number, total: number) { this.upload.onprogress?.({ lengthComputable: true, loaded, total }); }
  finish(status: number) { this.status = status; this.onload?.(); }
}

describe('a stalled bulk file (28 Nov 2026: 16 files picked on a weak connection, none arrived)', () => {
  const file = { name: 'a.pdf', size: 10 } as unknown as File;

  async function put(stallMs?: number) {
    vi.useFakeTimers();
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
    const { xhrPut } = await import('../p2Uploader');
    const progress: number[] = [];
    const outcome = xhrPut('https://storage.example/a', {}, file, (share) => progress.push(share), stallMs)
      .then(() => 'uploaded', (cause: unknown) => cause);
    await Promise.resolve();
    return { outcome, progress, request: FakeXhr.last };
  }

  it('is stopped and reported when no data moves for the given time, and not tried again', async () => {
    const { StorageStalledError } = await import('../p2Uploader');
    const { outcome, request } = await put(60_000);
    request.move(2, 10);                      // some data moved: the watch starts again
    await vi.advanceTimersByTimeAsync(59_000);
    expect(request.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);  // a full minute with nothing moving
    expect(request.aborted).toBe(true);
    const cause = await outcome;
    expect(cause).toBeInstanceOf(StorageStalledError);
    expect(isRetryableStorageError(cause)).toBe(false);
    expect((cause as Error).message).toContain('No data moved for a minute');
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('goes through while data keeps moving, however long the file takes', async () => {
    const { outcome, progress, request } = await put(60_000);
    for (let sent = 1; sent <= 9; sent += 1) {
      await vi.advanceTimersByTimeAsync(50_000);
      request.move(sent, 10);
    }
    request.finish(200);
    expect(await outcome).toBe('uploaded');
    expect(request.aborted).toBe(false);
    expect(progress.at(-1)).toBeCloseTo(0.9);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is not watched where no time is given (uploads to a booking are unchanged)', async () => {
    const { outcome, request } = await put();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(request.aborted).toBe(false);
    request.finish(200);
    expect(await outcome).toBe('uploaded');
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});
