import { describe, expect, it } from 'vitest';

import { emptyTally, record, recordVisit, type StoredTally } from './activityTally';
import { confirm, KEEP_DAYS, nextSend, nothingSent, parseSent, trim, trimSent, type SentRecord } from './activitySend';

const T0 = Date.parse('2026-12-23T04:30:00Z'); // 10:00 IST
const DAY = 86_400_000;
const BROWSER_LIMIT = 64 * 1024;

const busyDay = (start: number, screens: number, from: StoredTally = emptyTally()): StoredTally => {
  let tally = from;
  for (let i = 0; i < screens; i += 1) {
    const at = start + i * 40_000;
    tally = recordVisit(record(tally, at, 'K'), at, i % 2 ? '/journeys/:id/deal' : '/journeys/:id/documents', `6f1b2c3d-0000-4000-8000-${String(i).padStart(12, '0')}`);
  }
  return tally;
};

/** Sends everything, as the tracker does; returns what the server got. */
function sendAll(tally: StoredTally, sent: SentRecord, now: number) {
  const messages: NonNullable<ReturnType<typeof nextSend>>[] = [];
  let state = { tally, sent };
  for (const { date } of tally.days) {
    for (;;) {
      const day = state.tally.days.find((d) => d.date === date);
      const next = day && nextSend(day, state.sent.days[date], 'WEB');
      if (!next) break;
      messages.push(next);
      const after = confirm(state.sent, date, next.after, now);
      const kept = trim(state.tally, after, now, 'WEB');
      state = { tally: kept, sent: trimSent(after, kept) };
    }
  }
  return { messages, ...state };
}

describe('sending the time on Verigence', () => {
  it('sends a very busy day in messages a browser accepts, each screen once', () => {
    const { messages } = sendAll(busyDay(T0, 700), nothingSent(), T0 + 8 * 3_600_000);
    const visits = messages.flatMap((m) => m.payload.visits ?? []);
    expect(visits).toHaveLength(700);
    expect(new Set(visits.map((v) => v.at)).size).toBe(700);
    for (const m of messages) expect(JSON.stringify(m.payload).length).toBeLessThan(BROWSER_LIMIT / 2);
  });

  it('then sends only what is new, and nothing when nothing changed', () => {
    const first = sendAll(busyDay(T0, 60), nothingSent(), T0 + 3_600_000);
    expect(sendAll(first.tally, first.sent, T0 + 3_600_000).messages).toHaveLength(0);
    const later = recordVisit(record(first.tally, T0 + 3_700_000, 'K'), T0 + 3_700_000, '/my-tasks');
    const { messages } = sendAll(later, first.sent, T0 + 3_800_000);
    expect(messages).toHaveLength(1);
    expect(messages[0].payload.visits?.map((v) => v.screen)).toEqual(['/my-tasks']);
    // The minutes are the whole day's: the server keeps the busiest state of each.
    expect(messages[0].payload.minuteStates?.replace(/\./g, '').length).toBeGreaterThan(40);
  });

  it('keeps a day that could not be sent, up to the days Audit Core takes', () => {
    const tally = record(record(busyDay(T0 - 3 * DAY, 5), T0 - (KEEP_DAYS + 1) * DAY, 'K'), T0, 'K');
    expect(trim(tally, nothingSent(), T0, 'WEB').days.map((d) => d.date)).toEqual(['2026-12-20', '2026-12-23']);
    const done = sendAll(trim(tally, nothingSent(), T0, 'WEB'), nothingSent(), T0);
    expect(done.messages.map((m) => m.payload.date)).toEqual(['2026-12-20', '2026-12-23']);
    // Confirmed: the past day leaves the device, today stays.
    expect(done.tally.days.map((d) => d.date)).toEqual(['2026-12-23']);
    expect(Object.keys(done.sent.days)).toEqual(['2026-12-23']);
  });

  it('survives bad storage', () => {
    expect(parseSent('{no')).toEqual(nothingSent());
    expect(parseSent(null)).toEqual(nothingSent());
  });
});
