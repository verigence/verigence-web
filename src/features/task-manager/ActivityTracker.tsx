import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';

import { AuditCoreHttpError } from '../../services/audit-core/client';
import { getActivitySettings, OUTSIDE_PROJECT, postActivity } from '../../services/audit-core/taskManager';
import { useProjectContextStore } from '../../store/projectContextStore';
import { useSessionStore } from '../../store/sessionStore';
import {
  activitySource, classify, isTap, parseTally, readingWindow, record, recordVisit, screenOf, type StoredTally,
} from './activityTally';
import { confirm, nextSend, parseSent, RETRY_AFTER_MS, SEND_EVERY_MS, trim, trimSent } from './activitySend';
import { accessTokenSubject } from '../uc03/projectContext';
import type { ActivitySource } from '../../services/audit-core/taskManager';

const TICK_MS = 15_000;
const OUTSIDE_AFTER_MS = 30_000;
// Looking at another tab does not send each time; what waits is safe on the device.
const HIDDEN_SEND_GAP_MS = 5 * 60_000;
const SCROLL_WRITE_GAP_MS = 5_000;
// The reading window is read on start and every 3 hours, and comes back with every send.
const SETTINGS_REFRESH_MS = 3 * 60 * 60_000;

function clientKind(): ActivitySource {
  return activitySource(Capacitor.getPlatform(), navigator.userAgent,
    (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile);
}

/** Where this person's tally is kept on this device: by who they are, not by an e-mail that a reopened session may not have. */
function tallyKey(tenantId: string, accessToken: string, email: string): string {
  const key = `verigence.activity.v2:${tenantId}:${accessTokenSubject(accessToken) ?? (email || 'me')}`;
  try {
    // What the earlier version had not managed to send goes along once.
    const before = `verigence.activity.v1:${tenantId}:${email}`;
    const old = email ? window.localStorage.getItem(before) : null;
    if (old) {
      if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, old);
      window.localStorage.removeItem(before);
    }
  } catch {
    // Storage blocked: nothing to bring along.
  }
  return key;
}

const readTally = (key: string): StoredTally => {
  try {
    return parseTally(window.localStorage.getItem(key));
  } catch {
    return parseTally(null);
  }
};

/** One send at a time in this tab. */
let sending = false;

/**
 * Counts time on Verigence and sends what is new every 15 minutes (product owner, 23 Dec 2026; every minute before)
 * and when the page is hidden or closed. What could not be sent stays on the device for up to 7 days and goes with
 * the next send. With no Project open (myHR, administration) the time is kept as outside a Project.
 * Renders nothing.
 *
 * What counts as work (product owner 2026-11-09): a click (mouse or pen button down), a key,
 * or a tap. A tap is a touch that comes up within 10 px and 1 second of where it went down
 * (pointerup); a touch that starts a scroll is cancelled by the browser (pointercancel) or
 * moves further, and never counts. 'click' events are not used: a phone browser does not send
 * one for a tap on text or empty space, so taps on a page being read would be missed.
 * Scroll and mouse wheel are recorded only as scrolling (S) and never make a minute active.
 */
export default function ActivityTracker() {
  const projectId = useProjectContextStore((s) => (s.selectedProject?.operatingRole ? s.selectedProject.tenantId : undefined));
  // Outside a Project only once it is clear none is about to open: at sign-in it opens after a moment.
  const [outside, setOutside] = useState(false);
  useEffect(() => {
    if (projectId) {
      setOutside(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setOutside(true), OUTSIDE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [projectId]);
  const tenantId = projectId ?? (outside ? OUTSIDE_PROJECT : undefined);
  const accessToken = useSessionStore((s) => s.accessToken);
  const email = useSessionStore((s) => s.email);
  const displayName = useSessionStore((s) => s.displayName);

  useEffect(() => {
    if (!tenantId || !accessToken) return undefined;
    const key = tallyKey(tenantId, accessToken, email);
    const sentKey = `${key}:sent`;
    const windowKey = `verigence.activity.window:${tenantId}`;
    const kind = clientKind();
    const read = () => readTally(key);
    const write = (tally: StoredTally) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(tally));
      } catch {
        // Storage full or blocked: the minute is simply not counted.
      }
    };
    const visible = () => document.visibilityState === 'visible';

    // The reading window: the last one read (shared with the other tabs), until Audit Core answers.
    let windowMinutes = (() => {
      try {
        return readingWindow(window.localStorage.getItem(windowKey));
      } catch {
        return readingWindow(null);
      }
    })();
    const applyWindow = (value: unknown) => {
      if (value === undefined || value === null) return;
      windowMinutes = readingWindow(value);
      try {
        window.localStorage.setItem(windowKey, String(windowMinutes));
      } catch {
        // Kept in memory only.
      }
    };
    const loadWindow = () => {
      if (tenantId === OUTSIDE_PROJECT) return; // comes back with every send
      void getActivitySettings(tenantId, accessToken)
        .then((settings) => applyWindow(settings.readingWindowMinutes))
        .catch(() => undefined); // keep the last value, or 3
    };

    let lastClickMinute = -1;
    const onWork = () => {
      const now = Date.now();
      const minute = Math.floor(now / 60_000);
      const tally = read();
      if (minute === lastClickMinute && tally.lastClickAt > now - 5_000) return;
      lastClickMinute = minute;
      write(record({ ...tally, lastClickAt: Math.max(tally.lastClickAt, now) }, now, 'K'));
    };
    let lastScrollWrite = 0;
    let lastScrollMinute = -1;
    const onScroll = () => {
      const now = Date.now();
      const minute = Math.floor(now / 60_000);
      if (minute === lastScrollMinute && now - lastScrollWrite < SCROLL_WRITE_GAP_MS) return;
      lastScrollMinute = minute;
      lastScrollWrite = now;
      const tally = read();
      const next = { ...tally, lastScrollAt: Math.max(tally.lastScrollAt, now) };
      write(record(next, now, classify(now, visible(), next.lastClickAt, next.lastScrollAt, windowMinutes)));
    };
    // A touch is a tap only when it comes up near where it went down (not a scroll).
    const touches = new Map<number, { x: number; y: number; at: number }>();
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'touch') {
        touches.set(event.pointerId, { x: event.clientX, y: event.clientY, at: Date.now() });
        return;
      }
      onWork();
    };
    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return;
      const start = touches.get(event.pointerId);
      touches.delete(event.pointerId);
      if (start && isTap(start, { x: event.clientX, y: event.clientY, at: Date.now() })) onWork();
    };
    const onPointerCancel = (event: PointerEvent) => {
      touches.delete(event.pointerId);
    };
    const readSent = () => {
      try {
        return parseSent(window.localStorage.getItem(sentKey));
      } catch {
        return parseSent(null);
      }
    };
    let tryAgainAt = 0;
    const post = async (payload: Parameters<typeof postActivity>[1], leaving: boolean) => {
      try {
        return await postActivity(tenantId, payload, accessToken, leaving);
      } catch (error) {
        // No access to the Project's work: the time still counts, outside a Project.
        if (tenantId !== OUTSIDE_PROJECT && error instanceof AuditCoreHttpError && error.status === 403) {
          return postActivity(OUTSIDE_PROJECT, payload, accessToken, leaving);
        }
        throw error;
      }
    };
    /** Sends what the server has not confirmed. `leaving`: the page is being hidden or closed, one small send a day. */
    const send = async (leaving = false) => {
      if (sending && !leaving) return;
      sending = true;
      try {
        // Today first: a page being closed may only finish one.
        for (const { date } of [...read().days].sort((a, b) => b.date.localeCompare(a.date))) {
          for (let more = true; more;) {
            const day = read().days.find((d) => d.date === date);
            const next = day && nextSend(day, readSent().days[date], kind, displayName && displayName !== 'User' ? displayName : undefined);
            if (!next) break;
            const answer = await post(next.payload, leaving);
            applyWindow(answer?.readingWindowMinutes);
            if (!answer?.recorded) {
              tryAgainAt = Date.now() + SEND_EVERY_MS; // the night's sleep: kept, and sent when it opens
              return;
            }
            const sent = confirm(readSent(), date, next.after, Date.now());
            const kept = trim(read(), sent, Date.now(), kind);
            write(kept);
            window.localStorage.setItem(sentKey, JSON.stringify(trimSent(sent, kept)));
            more = next.more && !leaving;
          }
        }
      } catch {
        tryAgainAt = Date.now() + RETRY_AFTER_MS; // kept on the device
      } finally {
        sending = false;
      }
    };
    const tick = () => {
      const now = Date.now();
      const tally = read();
      write(record(tally, now, classify(now, visible(), tally.lastClickAt, tally.lastScrollAt, windowMinutes)));
      // Checked here and not on a 15-minute timer of its own: every renewed sign-in (13 minutes) would restart that.
      if (now >= tryAgainAt && now - readSent().sentAt >= SEND_EVERY_MS) void send();
    };
    const onVisibility = () => {
      tick();
      if (!visible() && Date.now() - readSent().sentAt >= HIDDEN_SEND_GAP_MS) void send(true);
    };
    const onPageHide = () => {
      tick();
      void send(true);
    };

    const options = { passive: true, capture: true } as const;
    window.addEventListener('pointerdown', onPointerDown, options);
    window.addEventListener('pointerup', onPointerUp, options);
    window.addEventListener('pointercancel', onPointerCancel, options);
    window.addEventListener('keydown', onWork, options);
    window.addEventListener('wheel', onScroll, options);
    window.addEventListener('scroll', onScroll, options);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    loadWindow();
    tick();
    const ticker = window.setInterval(tick, TICK_MS);
    const settingsTimer = window.setInterval(loadWindow, SETTINGS_REFRESH_MS);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, { capture: true });
      window.removeEventListener('pointerup', onPointerUp, { capture: true });
      window.removeEventListener('pointercancel', onPointerCancel, { capture: true });
      window.removeEventListener('keydown', onWork, { capture: true });
      window.removeEventListener('wheel', onScroll, { capture: true });
      window.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.clearInterval(ticker);
      window.clearInterval(settingsTimer);
      // Another Project opened, or signed out: send now. A renewed sign-in alone (every 13 minutes) carries on.
      const project = useProjectContextStore.getState().selectedProject?.tenantId;
      if (!useSessionStore.getState().accessToken || (project ?? OUTSIDE_PROJECT) !== tenantId) void send(true);
    };
  }, [tenantId, accessToken, email, displayName]);

  // Each screen or journey tab opened (2026-10-28).
  const location = useLocation();
  useEffect(() => {
    if (!tenantId || !accessToken) return;
    const key = tallyKey(tenantId, accessToken, email);
    const { screen, journeyId } = screenOf(location.pathname, location.search);
    try {
      window.localStorage.setItem(key, JSON.stringify(recordVisit(readTally(key), Date.now(), screen, journeyId)));
    } catch {
      // Storage full or blocked: the visit is simply not recorded.
    }
  }, [location.pathname, location.search, tenantId, accessToken, email]);

  return null;
}
