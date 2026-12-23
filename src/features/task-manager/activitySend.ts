/**
 * What of the time on Verigence is still to be sent (product owner, 23 Dec 2026).
 *
 * Until then every send carried the whole day's screens, every minute, for today and yesterday. A browser refuses a
 * message of more than 64 KB sent the way these are (keepalive), without telling anyone: after about 450 screens
 * nothing more of the day was recorded, and sooner after a busy day before. Now a send goes every 15 minutes and
 * when the page is left, carries only what the server has not confirmed, and stays far below that limit.
 */
import type { ActivityPayload, ActivitySource } from '../../services/audit-core/taskManager';
import { istDate, totals, type DayTally, type StoredTally } from './activityTally';

export const SEND_EVERY_MS = 15 * 60_000;
export const RETRY_AFTER_MS = 2 * 60_000;
/** A day not sent is kept this long; Audit Core takes it up to 7 days late. */
export const KEEP_DAYS = 7;
/** Screens in one send, in characters of JSON. With the minutes a send stays under 30 KB. */
export const MAX_VISITS_CHARS = 24_000;

export type DaySent = { minutes: string; lastVisitAt: number };
export type SentRecord = { sentAt: number; days: Record<string, DaySent> };

export const nothingSent = (): SentRecord => ({ sentAt: 0, days: {} });

export function parseSent(raw: string | null): SentRecord {
  if (!raw) return nothingSent();
  try {
    const value = JSON.parse(raw) as Partial<SentRecord>;
    return value && typeof value.days === 'object' && value.days ? { sentAt: Number(value.sentAt) || 0, days: value.days } : nothingSent();
  } catch {
    return nothingSent();
  }
}

export type Send = { payload: ActivityPayload; after: DaySent; more: boolean };

/** The next send for a day, or null when the server has all of it. */
export function nextSend(day: DayTally, sent: DaySent | undefined, kind: ActivitySource, displayName?: string): Send | null {
  if (!Object.keys(day.minutes).length) return null;
  const { visits: _all, ...figures } = totals(day);
  const waiting = (day.visits ?? []).filter((v) => v.at > (sent?.lastVisitAt ?? 0));
  if (!waiting.length && sent?.minutes === figures.minuteStates) return null;
  const visits: NonNullable<ActivityPayload['visits']> = [];
  let size = 0;
  for (const v of waiting) {
    const item = { at: new Date(v.at).toISOString(), screen: v.screen, journeyId: v.journeyId ?? null };
    size += JSON.stringify(item).length + 1;
    if (visits.length && size > MAX_VISITS_CHARS) break;
    visits.push(item);
  }
  return {
    payload: {
      date: day.date, clientKind: kind, displayName, ...figures, visits,
      firstActiveAt: day.firstActiveAt ?? null, lastActiveAt: day.lastActiveAt ?? null,
    },
    after: { minutes: figures.minuteStates, lastVisitAt: visits.length ? waiting[visits.length - 1].at : sent?.lastVisitAt ?? 0 },
    more: visits.length < waiting.length,
  };
}

/** The server confirmed a send. */
export function confirm(sent: SentRecord, date: string, after: DaySent, now: number): SentRecord {
  return { sentAt: now, days: { ...sent.days, [date]: after } };
}

/**
 * The tally without what is no longer needed: a past day the server has in full, a day too old to be taken, and
 * today's confirmed screens (the last one stays, so the same screen again is not a new visit).
 */
export function trim(tally: StoredTally, sent: SentRecord, now: number, kind: ActivitySource): StoredTally {
  const today = istDate(now);
  const oldest = istDate(now - KEEP_DAYS * 86_400_000);
  const days = tally.days
    .filter((d) => d.date === today || (d.date >= oldest && nextSend(d, sent.days[d.date], kind) !== null))
    .map((d) => {
      const upTo = sent.days[d.date]?.lastVisitAt ?? 0;
      const visits = d.visits?.filter((v, i, all) => v.at > upTo || i === all.length - 1);
      return visits && visits.length !== d.visits?.length ? { ...d, visits } : d;
    });
  return { ...tally, days };
}

/** The confirmations of days no longer in the tally are dropped too. */
export function trimSent(sent: SentRecord, tally: StoredTally): SentRecord {
  const kept = new Set(tally.days.map((d) => d.date));
  return { ...sent, days: Object.fromEntries(Object.entries(sent.days).filter(([date]) => kept.has(date))) };
}
