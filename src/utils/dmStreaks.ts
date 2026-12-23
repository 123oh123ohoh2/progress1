import type { DirectMessage } from '../types/studio';

export interface DmStreakRecord {
  days: number;
  lastMessageDate: string; // YYYY-MM-DD local day when BOTH sides last messaged
  status: 'active' | 'pending_today' | 'expired';
  pendingDate?: string; // YYYY-MM-DD local day for partial (one-sided) progress
  meSentOnPendingDate?: boolean;
  peerSentOnPendingDate?: boolean;
}

export type DmStreakMap = Record<string, DmStreakRecord>;
export type DmStreakSide = 'me' | 'peer';

export const DM_STREAKS_STORAGE_KEY = 'progress_dm_streaks_v1';

export function getDmStreakStorageKey(scope?: string | null): string {
  const clean = scope?.trim().toLowerCase();
  return clean ? `progress_dm_streaks_v2:${clean}` : DM_STREAKS_STORAGE_KEY;
}

export function getLocalDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getPreviousDayKey(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d - 1);
  return getLocalDayKey(dt);
}

export function loadDmStreaks(scope?: string | null): DmStreakMap {
  if (typeof window === 'undefined') return {};
  const storageKey = getDmStreakStorageKey(scope);
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      if (scope?.trim()) {
        return {};
      }
      const today = getLocalDayKey();
      const yesterday = getPreviousDayKey(today);
      const initial: DmStreakMap = {
        kaelen: {
          days: 5,
          lastMessageDate: yesterday,
          status: 'pending_today',
          pendingDate: today,
          meSentOnPendingDate: false,
          peerSentOnPendingDate: true,
        },
        nadia: { days: 3, lastMessageDate: today, status: 'active' },
        devon: { days: 2, lastMessageDate: today, status: 'active' },
      };
      window.localStorage.setItem(storageKey, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDmStreaks(map: DmStreakMap, scope?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getDmStreakStorageKey(scope), JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function evaluateDmStreak(
  record?: DmStreakRecord | null,
  todayKey = getLocalDayKey()
): {
  days: number;
  status: 'active' | 'pending_today' | 'expired';
  meSentToday: boolean;
  peerSentToday: boolean;
} {
  if (!record) {
    return { days: 0, status: 'expired', meSentToday: false, peerSentToday: false };
  }

  const prevDay = getPreviousDayKey(todayKey);
  const completedToday = record.days > 0 && record.lastMessageDate === todayKey;
  const pendingIsToday = record.pendingDate === todayKey;
  const meSentToday =
    completedToday || (pendingIsToday && Boolean(record.meSentOnPendingDate));
  const peerSentToday =
    completedToday || (pendingIsToday && Boolean(record.peerSentOnPendingDate));

  if (completedToday) {
    return {
      days: record.days,
      status: 'active',
      meSentToday: true,
      peerSentToday: true,
    };
  }
  if (record.days > 0 && record.lastMessageDate === prevDay) {
    return {
      days: record.days,
      status: 'pending_today',
      meSentToday,
      peerSentToday,
    };
  }
  return { days: 0, status: 'expired', meSentToday, peerSentToday };
}

export function advanceDmStreak(
  streaks: DmStreakMap,
  participantKey: string,
  side: DmStreakSide = 'me',
  todayKey = getLocalDayKey(),
  scope?: string | null
): {
  nextMap: DmStreakMap;
  incremented: boolean;
  unlocked: boolean;
  waitingFor: DmStreakSide | null;
} {
  const key = participantKey.trim().toLowerCase();
  if (!key) {
    return { nextMap: streaks, incremented: false, unlocked: false, waitingFor: null };
  }

  const current = streaks[key];
  if (current && current.days > 0 && current.lastMessageDate === todayKey) {
    return { nextMap: streaks, incremented: false, unlocked: false, waitingFor: null };
  }

  const prevDay = getPreviousDayKey(todayKey);
  const pendingIsToday = current?.pendingDate === todayKey;
  const meSent = (pendingIsToday && Boolean(current?.meSentOnPendingDate)) || side === 'me';
  const peerSent =
    (pendingIsToday && Boolean(current?.peerSentOnPendingDate)) || side === 'peer';

  // Both people must exchange a message on the same day to unlock or extend the streak.
  if (meSent && peerSent) {
    const keptFromYesterday = Boolean(
      current && current.days > 0 && current.lastMessageDate === prevDay
    );
    const nextDays = keptFromYesterday ? current!.days + 1 : 1;
    const nextMap: DmStreakMap = {
      ...streaks,
      [key]: {
        days: nextDays,
        lastMessageDate: todayKey,
        status: 'active',
      },
    };
    saveDmStreaks(nextMap, scope);
    return {
      nextMap,
      incremented: true,
      unlocked: nextDays === 1,
      waitingFor: null,
    };
  }

  const wasAliveYesterday = Boolean(
    current && current.days > 0 && current.lastMessageDate === prevDay
  );
  const waitingFor: DmStreakSide = meSent ? 'peer' : 'me';

  if (
    pendingIsToday &&
    current?.meSentOnPendingDate === meSent &&
    current?.peerSentOnPendingDate === peerSent
  ) {
    return { nextMap: streaks, incremented: false, unlocked: false, waitingFor };
  }

  const nextMap: DmStreakMap = {
    ...streaks,
    [key]: {
      days: wasAliveYesterday ? current!.days : 0,
      lastMessageDate: wasAliveYesterday ? prevDay : '',
      status: wasAliveYesterday ? 'pending_today' : 'expired',
      pendingDate: todayKey,
      meSentOnPendingDate: meSent,
      peerSentOnPendingDate: peerSent,
    },
  };
  saveDmStreaks(nextMap, scope);
  return { nextMap, incremented: false, unlocked: false, waitingFor };
}

export function computeDmStreakFromMessages(
  messages: Pick<DirectMessage, 'senderId' | 'createdAtIso'>[],
  myHandles: string[],
  todayKey = getLocalDayKey()
): DmStreakRecord {
  const mySet = new Set(
    myHandles.map((h) => h.trim().toLowerCase()).filter(Boolean)
  );
  const daySides: Record<string, { me: boolean; peer: boolean }> = {};

  for (const msg of messages) {
    if (!msg.createdAtIso) continue;
    const parsed = new Date(msg.createdAtIso);
    if (Number.isNaN(parsed.getTime())) continue;
    const dayKey = getLocalDayKey(parsed);
    const entry = daySides[dayKey] ?? { me: false, peer: false };
    const senderLower = (msg.senderId || '').trim().toLowerCase();
    if (mySet.has(senderLower)) {
      entry.me = true;
    } else if (senderLower) {
      entry.peer = true;
    }
    daySides[dayKey] = entry;
  }

  const countConsecutiveMutualDays = (endDayKey: string): number => {
    let count = 0;
    let cursor = endDayKey;
    while (daySides[cursor]?.me && daySides[cursor]?.peer) {
      count += 1;
      cursor = getPreviousDayKey(cursor);
    }
    return count;
  };

  const prevDay = getPreviousDayKey(todayKey);
  if (daySides[todayKey]?.me && daySides[todayKey]?.peer) {
    return {
      days: countConsecutiveMutualDays(todayKey),
      lastMessageDate: todayKey,
      status: 'active',
    };
  }

  if (daySides[prevDay]?.me && daySides[prevDay]?.peer) {
    const todayEntry = daySides[todayKey];
    return {
      days: countConsecutiveMutualDays(prevDay),
      lastMessageDate: prevDay,
      status: 'pending_today',
      ...(todayEntry
        ? {
            pendingDate: todayKey,
            meSentOnPendingDate: todayEntry.me,
            peerSentOnPendingDate: todayEntry.peer,
          }
        : {}),
    };
  }

  const todayEntry = daySides[todayKey];
  return {
    days: 0,
    lastMessageDate: '',
    status: 'expired',
    ...(todayEntry
      ? {
          pendingDate: todayKey,
          meSentOnPendingDate: todayEntry.me,
          peerSentOnPendingDate: todayEntry.peer,
        }
      : {}),
  };
}

export function reconcileDmStreakFromMessages(
  streaks: DmStreakMap,
  participantKey: string,
  messages: Pick<DirectMessage, 'senderId' | 'createdAtIso'>[],
  myHandles: string[],
  isFullHistory = true,
  todayKey = getLocalDayKey(),
  scope?: string | null
): { nextMap: DmStreakMap; changed: boolean; incremented: boolean } {
  const key = participantKey.trim().toLowerCase();
  if (!key || messages.length === 0) {
    return { nextMap: streaks, changed: false, incremented: false };
  }

  const current = streaks[key];
  const computed = computeDmStreakFromMessages(messages, myHandles, todayKey);
  const prevDay = getPreviousDayKey(todayKey);

  // Merge pending flags from both live local cache and backend messages for today.
  const currentPendingIsToday = current?.pendingDate === todayKey;
  const computedPendingIsToday = computed.pendingDate === todayKey;
  const meSentToday =
    computed.lastMessageDate === todayKey ||
    (current?.days ? current.lastMessageDate === todayKey : false) ||
    (computedPendingIsToday && Boolean(computed.meSentOnPendingDate)) ||
    (currentPendingIsToday && Boolean(current?.meSentOnPendingDate));
  const peerSentToday =
    computed.lastMessageDate === todayKey ||
    (current?.days ? current.lastMessageDate === todayKey : false) ||
    (computedPendingIsToday && Boolean(computed.peerSentOnPendingDate)) ||
    (currentPendingIsToday && Boolean(current?.peerSentOnPendingDate));

  let resolved: DmStreakRecord;
  if (meSentToday && peerSentToday) {
    const cachedDaysToday =
      current && current.lastMessageDate === todayKey ? current.days : 0;
    const cachedExtendedDays =
      current && current.days > 0 && current.lastMessageDate === prevDay
        ? current.days + 1
        : 0;
    const nextDays = Math.max(computed.days, cachedDaysToday, cachedExtendedDays, 1);
    resolved = {
      days: nextDays,
      lastMessageDate: todayKey,
      status: 'active',
    };
  } else if (computed.lastMessageDate === prevDay || (current && current.days > 0 && current.lastMessageDate === prevDay)) {
    const nextDays = Math.max(
      computed.lastMessageDate === prevDay ? computed.days : 0,
      current && current.lastMessageDate === prevDay ? current.days : 0
    );
    resolved = {
      days: nextDays,
      lastMessageDate: prevDay,
      status: 'pending_today',
      ...(meSentToday || peerSentToday
        ? {
            pendingDate: todayKey,
            meSentOnPendingDate: meSentToday,
            peerSentOnPendingDate: peerSentToday,
          }
        : {}),
    };
  } else if (!isFullHistory && current && current.days > 0 && current.lastMessageDate === todayKey) {
    resolved = current;
  } else {
    resolved = {
      days: 0,
      lastMessageDate: '',
      status: 'expired',
      ...(meSentToday || peerSentToday
        ? {
            pendingDate: todayKey,
            meSentOnPendingDate: meSentToday,
            peerSentOnPendingDate: peerSentToday,
          }
        : {}),
    };
  }

  const unchanged =
    current &&
    current.days === resolved.days &&
    current.lastMessageDate === resolved.lastMessageDate &&
    current.status === resolved.status &&
    current.pendingDate === resolved.pendingDate &&
    Boolean(current.meSentOnPendingDate) === Boolean(resolved.meSentOnPendingDate) &&
    Boolean(current.peerSentOnPendingDate) === Boolean(resolved.peerSentOnPendingDate);

  if (unchanged) {
    return { nextMap: streaks, changed: false, incremented: false };
  }

  const incremented =
    resolved.status === 'active' &&
    resolved.days > (current?.lastMessageDate === todayKey ? current.days : current?.days ?? 0);

  const nextMap: DmStreakMap = {
    ...streaks,
    [key]: resolved,
  };
  saveDmStreaks(nextMap, scope);
  return { nextMap, changed: true, incremented };
}
