import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchRoomMessages,
  sendChatMessageRest,
} from '../services/progressApi';
import type {
  MakerProfile,
  WatchChatMessage,
  WatchParticipant,
  WatchParty,
  WatchProtocolEvent,
  WatchSessionItem,
} from '../types/studio';
import {
  encodeStickerMessage,
  extractStickerFromText,
  formatClockTime,
  type BackendChatMessage,
  type BackendUser,
} from '../utils/backendAdapter';
import { playReceiveSound } from '../utils/soundEffects';
import {
  DEFAULT_WATCH_PARTY_CODE,
  WATCH_LOBBY_ROOM,
  WATCH_PARTICIPANT_TTL_MS,
  WATCH_PARTIES_STORAGE_KEY,
  applyWatchEventToParty,
  buildWatchRoomId,
  decodeWatchEvent,
  encodeWatchEvent,
  isWatchProtocolBody,
  makeWatchEventId,
  normalizeRoomCode,
  pruneStaleParticipants,
  reconcilePresenceEvent,
  reconcileWatchChatMessage,
  sanitizeQueueItemForSync,
  seedSessionsToDefaultParty,
} from '../utils/watchParty';

interface UseWatchPartiesOptions {
  seedSessions: WatchSessionItem[];
  seedChat: WatchChatMessage[];
  currentUser: MakerProfile;
  liveUser: BackendUser | null;
  isActiveView: boolean;
  onToast: (message: string) => void;
}

const BROADCAST_CHANNEL_NAME = 'progress:watch-parties:v1';
const LOCAL_HEARTBEAT_MS = 15_000;
const REMOTE_HEARTBEAT_MS = 25_000;
const ACTIVE_ROOM_POLL_MS = 15_000;
const LOBBY_POLL_MS = 20_000;
const MAX_BG_ROOMS_POLLED = 6;

function loadStoredParties(defaultParty: WatchParty): WatchParty[] {
  try {
    const raw = window.localStorage.getItem(WATCH_PARTIES_STORAGE_KEY);
    if (!raw) return [defaultParty];
    const parsed = JSON.parse(raw) as WatchParty[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [defaultParty];
    const hasDefault = parsed.some(
      (p) => normalizeRoomCode(p.code) === DEFAULT_WATCH_PARTY_CODE
    );
    return hasDefault ? parsed : [defaultParty, ...parsed];
  } catch {
    return [defaultParty];
  }
}

function parseTimestampTag(text: string): { cleanText: string; timestampTagSec?: number } {
  const match = text.match(/^@(\d{1,2}):(\d{2})(?:\s+(.*))?$/);
  if (!match) return { cleanText: text };
  const mins = Number(match[1]);
  const secs = Number(match[2]);
  if (!Number.isFinite(mins) || !Number.isFinite(secs) || secs >= 60) {
    return { cleanText: text };
  }
  return {
    cleanText: (match[3] || '').trim(),
    timestampTagSec: mins * 60 + secs,
  };
}

function backendMsgToWatchChat(msg: BackendChatMessage): WatchChatMessage {
  const rawBody = msg.body || '';
  const { cleanText: afterSticker, stickerUrl } = extractStickerFromText(rawBody);
  const { cleanText, timestampTagSec } = parseTimestampTag(afterSticker);
  return {
    id: msg.id || `wc-${Date.now()}-${Math.random()}`,
    authorId: msg.author || 'member',
    authorName: msg.author || 'Member',
    authorHandle: msg.author || 'member',
    text: cleanText,
    stickerUrl,
    timestampTagSec,
    createdAt: msg.time ? formatClockTime(msg.time) : formatClockTime(new Date().toISOString()),
  };
}

export function useWatchParties({
  seedSessions,
  seedChat,
  currentUser,
  liveUser,
  isActiveView,
  onToast,
}: UseWatchPartiesOptions) {
  const defaultPartyRef = useRef<WatchParty | null>(null);
  if (!defaultPartyRef.current) {
    defaultPartyRef.current = seedSessionsToDefaultParty(seedSessions);
  }

  const [parties, setParties] = useState<WatchParty[]>(() =>
    loadStoredParties(defaultPartyRef.current!)
  );
  const [activePartyCode, setActivePartyCode] = useState<string>(DEFAULT_WATCH_PARTY_CODE);
  const [messagesByRoom, setMessagesByRoom] = useState<Record<string, WatchChatMessage[]>>(() => ({
    [DEFAULT_WATCH_PARTY_CODE]: seedChat,
  }));
  const [participantsByRoom, setParticipantsByRoom] = useState<
    Record<string, WatchParticipant[]>
  >({});
  const [latestReaction, setLatestReaction] = useState<{
    seq: number;
    emoji?: string;
    stickerUrl?: string;
    byHandle: string;
  } | null>(null);
  const [latestSyncNotice, setLatestSyncNotice] = useState<{
    seq: number;
    text: string;
  } | null>(null);

  const bcRef = useRef<BroadcastChannel | null>(null);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const presenceLastTsRef = useRef<Record<string, Record<string, number>>>({});
  const reactionSeqRef = useRef(0);
  const noticeSeqRef = useRef(0);
  const remoteDisabledRoomsRef = useRef<Set<string>>(new Set());
  const currentUserRef = useRef(currentUser);
  const activeCodeRef = useRef(activePartyCode);
  const partiesRef = useRef(parties);
  const participantsByRoomRef = useRef(participantsByRoom);

  currentUserRef.current = currentUser;
  activeCodeRef.current = activePartyCode;
  partiesRef.current = parties;
  participantsByRoomRef.current = participantsByRoom;

  // Persist watch parties locally so refreshes keep created rooms and queues
  useEffect(() => {
    try {
      const activeOnly = parties.filter((p) => !p.ended);
      window.localStorage.setItem(WATCH_PARTIES_STORAGE_KEY, JSON.stringify(activeOnly));
    } catch {
      // ignore storage quota errors
    }
  }, [parties]);

  const pushNotice = useCallback((text: string) => {
    noticeSeqRef.current += 1;
    setLatestSyncNotice({ seq: noticeSeqRef.current, text });
  }, []);

  const appendSystemMessage = useCallback((roomCode: string, text: string, dedupeId?: string) => {
    const code = normalizeRoomCode(roomCode);
    setMessagesByRoom((prev) => {
      const list = prev[code] || [];
      if (dedupeId && list.some((m) => m.id === dedupeId)) return prev;
      return {
        ...prev,
        [code]: [
          ...list.slice(-149),
          {
            id: dedupeId || `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            authorId: 'system',
            authorName: 'System',
            text,
            isSystem: true,
            createdAt: formatClockTime(new Date().toISOString()),
          },
        ],
      };
    });
  }, []);

  const applyEventInternal = useCallback(
    (
      event: WatchProtocolEvent,
      source: 'local' | 'remote' | 'history',
      messageTimeIso?: string | null
    ) => {
      const code = normalizeRoomCode(event.roomCode);
      if (!code) return;
      if (seenEventsRef.current.has(event.eventId)) return;
      seenEventsRef.current.add(event.eventId);

      // Keep seen set bounded
      if (seenEventsRef.current.size > 1000) {
        const first = seenEventsRef.current.values().next().value;
        if (first) seenEventsRef.current.delete(first);
      }

      if (event.type === 'party_upsert') {
        const safeQueue = event.party.queue
          .map(sanitizeQueueItemForSync)
          .filter((item): item is NonNullable<typeof item> => Boolean(item));
        const normalizedParty: WatchParty = {
          ...event.party,
          code,
          queue: safeQueue,
        };
        setParties((prev) => {
          const exists = prev.find((p) => normalizeRoomCode(p.code) === code);
          if (!exists) return [normalizedParty, ...prev];
          const hasNewerPlayback = normalizedParty.playback.updatedAt >= exists.playback.updatedAt;
          return prev.map((p) => {
            if (normalizeRoomCode(p.code) !== code) return p;
            return {
              ...exists,
              title: normalizedParty.title || exists.title,
              category: normalizedParty.category || exists.category,
              hostId: normalizedParty.hostId || exists.hostId,
              hostName: normalizedParty.hostName || exists.hostName,
              hostHandle: normalizedParty.hostHandle || exists.hostHandle,
              playback: hasNewerPlayback ? normalizedParty.playback : exists.playback,
              queue:
                hasNewerPlayback && normalizedParty.queue.length >= exists.queue.length
                  ? normalizedParty.queue
                  : exists.queue,
            };
          });
        });
        return;
      }

      if (event.type === 'react') {
        // Don't replay historical reactions when joining a room
        if (source === 'remote' && code === normalizeRoomCode(activeCodeRef.current)) {
          reactionSeqRef.current += 1;
          setLatestReaction({
            seq: reactionSeqRef.current,
            emoji: event.emoji,
            stickerUrl: event.stickerUrl,
            byHandle: event.byHandle,
          });
        }
        return;
      }

      if (event.type === 'presence') {
        const presenceEvent = event;
        const now = Date.now();
        setParticipantsByRoom((prev) => {
          const existingList = prev[code] || [];
          const result = reconcilePresenceEvent({
            existing: existingList,
            lastEventTsByHandle: presenceLastTsRef.current[code] || {},
            event: presenceEvent,
            source,
            messageTimeIso,
            nowMs: now,
            ttlMs: WATCH_PARTICIPANT_TTL_MS,
          });
          presenceLastTsRef.current[code] = result.lastEventTsByHandle;
          if (
            !result.applied &&
            result.participants.length === existingList.length
          ) {
            return prev;
          }
          const next: Record<string, WatchParticipant[]> = {
            ...prev,
            [code]: result.participants,
          };
          // If participant joined this room (not leaving), prune them from other rooms so they don't linger in studio-lounge
          if (!presenceEvent.leaving && presenceEvent.participant?.handle) {
            const joinedHandle = presenceEvent.participant.handle.toLowerCase();
            for (const otherCode of Object.keys(next)) {
              if (otherCode !== code && next[otherCode]) {
                const filtered = next[otherCode].filter(
                  (p) => p.handle.toLowerCase() !== joinedHandle
                );
                if (filtered.length !== next[otherCode].length) {
                  next[otherCode] = filtered;
                }
              }
            }
          }
          return next;
        });
        return;
      }

      if (event.type === 'chat') {
        const chatMessage = event.message;
        setMessagesByRoom((prev) => {
          const list = prev[code] || [];
          const next = reconcileWatchChatMessage(list, chatMessage);
          return next === list ? prev : { ...prev, [code]: next };
        });
        if (
          source === 'remote' &&
          code === normalizeRoomCode(activeCodeRef.current) &&
          chatMessage.authorHandle?.toLowerCase() !== currentUserRef.current.handle.toLowerCase()
        ) {
          playReceiveSound();
        }
        return;
      }

      // State-mutating events
      if (event.type === 'queue_add') {
        const sanitized = sanitizeQueueItemForSync(event.item);
        if (!sanitized) return;
        event = { ...event, item: sanitized };
      }

      setParties((prev) => {
        const hasParty = prev.some((p) => normalizeRoomCode(p.code) === code);
        if (!hasParty) return prev;
        return prev.map((p) =>
          normalizeRoomCode(p.code) === code ? applyWatchEventToParty(p, event) : p
        );
      });

      if (source === 'remote' && code === normalizeRoomCode(activeCodeRef.current)) {
        if (event.type === 'playback') {
          const by = event.playback.updatedByHandle;
          pushNotice(
            event.playback.isPlaying ? `@${by} synced playback` : `@${by} paused`
          );
        } else if (event.type === 'queue_add') {
          appendSystemMessage(
            code,
            `@${event.item.addedByHandle} added "${event.item.title}"`,
            `sys-${event.eventId}`
          );
        } else if (event.type === 'party_end') {
          onToast(`Watch party #${code} ended by @${event.byHandle}`);
        }
      }
    },
    [appendSystemMessage, onToast, pushNotice]
  );

  const postRemoteEvent = useCallback(
    async (roomId: string, event: WatchProtocolEvent) => {
      if (!liveUser || remoteDisabledRoomsRef.current.has(roomId)) return;
      try {
        const res = await sendChatMessageRest({
          room: roomId,
          author: liveUser.username,
          body: encodeWatchEvent(event),
        });
        if (!res.ok && res.status === 403) {
          remoteDisabledRoomsRef.current.add(roomId);
        }
      } catch {
        // Silent fallback — local + BroadcastChannel still keeps state responsive
      }
    },
    [liveUser]
  );

  const dispatchEvent = useCallback(
    (event: WatchProtocolEvent, alsoToLobby = false) => {
      applyEventInternal(event, 'local');
      try {
        bcRef.current?.postMessage(event);
      } catch {
        // Ignore BroadcastChannel errors
      }
      if (liveUser) {
        void postRemoteEvent(buildWatchRoomId(event.roomCode), event);
        if (alsoToLobby) {
          void postRemoteEvent(WATCH_LOBBY_ROOM, event);
        }
      }
    },
    [applyEventInternal, liveUser, postRemoteEvent]
  );

  // Set up BroadcastChannel for instant real-time cross-tab sync
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    bcRef.current = bc;
    bc.onmessage = (ev: MessageEvent<WatchProtocolEvent>) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      applyEventInternal(ev.data, 'remote');
    };
    return () => {
      bc.close();
      bcRef.current = null;
    };
  }, [applyEventInternal]);

  // Periodically hydrate lobby parties & active rooms so even users on the Home page
  // see live watchers in the right-hand online list and party invite cards.
  useEffect(() => {
    if (!liveUser) return;
    let cancelled = false;

    const hydrateRoom = async (rawCode: string, includeChat: boolean) => {
      const code = normalizeRoomCode(rawCode);
      if (!code) return;
      const roomId = buildWatchRoomId(code);
      if (remoteDisabledRoomsRef.current.has(roomId)) return;
      const msgs = await fetchRoomMessages(roomId, includeChat ? 100 : 40).catch(() => null);
      if (cancelled || !msgs) return;

      const chatItems: WatchChatMessage[] = [];
      for (const m of msgs) {
        const decoded = decodeWatchEvent(m.body);
        if (decoded) {
          applyEventInternal(decoded, 'history', m.time);
        } else if (includeChat && !isWatchProtocolBody(m.body)) {
          chatItems.push(backendMsgToWatchChat(m));
        }
      }
      if (includeChat && chatItems.length > 0) {
        setMessagesByRoom((prev) => {
          const existing = prev[code] || [];
          let next = existing;
          for (const item of chatItems) {
            next = reconcileWatchChatMessage(next, item);
          }
          return next === existing ? prev : { ...prev, [code]: next };
        });
      }
    };

    const pollLobbyAndRooms = async () => {
      if (cancelled || document.hidden) return;
      const lobbyMsgs = await fetchRoomMessages(WATCH_LOBBY_ROOM, 60).catch(() => null);
      if (cancelled) return;

      const discoveredCodes = new Set<string>([DEFAULT_WATCH_PARTY_CODE]);
      const currentActive = normalizeRoomCode(activeCodeRef.current);
      if (currentActive) discoveredCodes.add(currentActive);

      if (lobbyMsgs) {
        for (const m of lobbyMsgs) {
          const decoded = decodeWatchEvent(m.body);
          if (decoded && (decoded.type === 'party_upsert' || decoded.type === 'party_end')) {
            applyEventInternal(decoded, 'history', m.time);
            const roomCode = normalizeRoomCode(decoded.roomCode);
            if (roomCode && decoded.type === 'party_upsert' && !decoded.party.ended) {
              discoveredCodes.add(roomCode);
            } else if (roomCode && decoded.type === 'party_end') {
              discoveredCodes.delete(roomCode);
            }
          }
        }
      }

      for (const p of partiesRef.current) {
        if (!p.ended) {
          const code = normalizeRoomCode(p.code);
          if (code) discoveredCodes.add(code);
        }
      }

      for (const roomKey of Object.keys(participantsByRoomRef.current)) {
        const code = normalizeRoomCode(roomKey);
        if (code) discoveredCodes.add(code);
      }

      // Always prioritize default room and active room when capping background room polls
      const orderedCodes = [
        ...(currentActive ? [currentActive] : []),
        DEFAULT_WATCH_PARTY_CODE,
        ...Array.from(discoveredCodes),
      ];
      const uniqueCodes = Array.from(new Set(orderedCodes)).slice(0, MAX_BG_ROOMS_POLLED);

      await Promise.all(
        uniqueCodes.map((code) => hydrateRoom(code, isActiveView && code === currentActive))
      );

      // Prune stale participants across all rooms after hydration
      const now = Date.now();
      setParticipantsByRoom((prev) => {
        let changed = false;
        const next: Record<string, WatchParticipant[]> = {};
        for (const [roomKey, list] of Object.entries(prev)) {
          const fresh = pruneStaleParticipants(list, now, WATCH_PARTICIPANT_TTL_MS);
          next[roomKey] = fresh;
          if (fresh !== list) changed = true;
        }
        return changed ? next : prev;
      });
    };

    void pollLobbyAndRooms();
    const pollIntervalMs = isActiveView ? ACTIVE_ROOM_POLL_MS : LOBBY_POLL_MS;
    const timer = window.setInterval(() => {
      void pollLobbyAndRooms();
    }, pollIntervalMs);

    const onVisibility = () => {
      if (!document.hidden) {
        void pollLobbyAndRooms();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [liveUser, isActiveView, activePartyCode, applyEventInternal]);

  // Broadcast presence heartbeat while in Watch Together (both local tabs and remote backend)
  useEffect(() => {
    if (!isActiveView || !activePartyCode) return;
    const code = normalizeRoomCode(activePartyCode);

    // Avoid broadcasting a transient guest handle while the signed-in profile is still hydrating
    if (liveUser && currentUser.handle.toLowerCase() === 'guest') {
      return;
    }

    const buildPresenceEvent = (leaving: boolean): WatchProtocolEvent => {
      const u = currentUserRef.current;
      const now = Date.now();
      return {
        type: 'presence',
        eventId: makeWatchEventId('pr'),
        roomCode: code,
        participant: {
          id: u.id,
          name: u.name,
          handle: u.handle,
          lastSeenAt: now,
        },
        leaving,
        ts: now,
      };
    };

    const sendRemotePresence = (leaving: boolean) => {
      dispatchEvent(buildPresenceEvent(leaving));
    };

    const sendLocalPresence = (leaving: boolean) => {
      const evt = buildPresenceEvent(leaving);
      applyEventInternal(evt, 'local');
      try {
        bcRef.current?.postMessage(evt);
      } catch {
        // ignore
      }
    };

    sendRemotePresence(false);

    const localTimer = window.setInterval(() => {
      sendLocalPresence(false);
      const now = Date.now();
      setParticipantsByRoom((prev) => {
        const list = prev[code] || [];
        const fresh = pruneStaleParticipants(list, now, WATCH_PARTICIPANT_TTL_MS);
        return fresh === list ? prev : { ...prev, [code]: fresh };
      });
    }, LOCAL_HEARTBEAT_MS);

    const remoteTimer = liveUser
      ? window.setInterval(() => {
          if (!document.hidden) {
            sendRemotePresence(false);
          }
        }, REMOTE_HEARTBEAT_MS)
      : null;

    const onPageHide = () => {
      sendLocalPresence(true);
    };
    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(localTimer);
      if (remoteTimer !== null) window.clearInterval(remoteTimer);
      window.removeEventListener('pagehide', onPageHide);
      if (liveUser) {
        sendRemotePresence(true);
      } else {
        sendLocalPresence(true);
      }
    };
  }, [isActiveView, activePartyCode, liveUser, currentUser.handle, dispatchEvent, applyEventInternal]);

  const selectOrJoinParty = useCallback(
    (rawCode: string) => {
      const code = normalizeRoomCode(rawCode);
      if (!code) return;
      setParties((prev) => {
        const existing = prev.find((p) => normalizeRoomCode(p.code) === code && !p.ended);
        if (existing) return prev;
        const placeholder: WatchParty = {
          code,
          title: `Party #${code}`,
          category: 'Visuals & Audio',
          hostId: currentUserRef.current.id,
          hostName: currentUserRef.current.name,
          hostHandle: currentUserRef.current.handle,
          createdAt: Date.now(),
          queue: [],
          playback: {
            currentItemId: null,
            isPlaying: false,
            elapsedSec: 0,
            updatedAt: 0,
            updatedByHandle: currentUserRef.current.handle,
          },
        };
        return [placeholder, ...prev];
      });
      setActivePartyCode(code);
    },
    []
  );

  const createParty = useCallback(
    (party: WatchParty) => {
      const code = normalizeRoomCode(party.code);
      const normalized = { ...party, code };
      setParties((prev) => [
        normalized,
        ...prev.filter((p) => normalizeRoomCode(p.code) !== code),
      ]);
      setActivePartyCode(code);
      dispatchEvent(
        {
          type: 'party_upsert',
          eventId: makeWatchEventId('pu'),
          roomCode: code,
          party: normalized,
          ts: Date.now(),
        },
        true
      );
      appendSystemMessage(
        code,
        `@${currentUser.handle} started "${normalized.title}"`,
        `sys-start-${code}-${normalized.createdAt}`
      );
      onToast(`Started party #${code}`);
    },
    [appendSystemMessage, currentUser.handle, dispatchEvent, onToast]
  );

  const leaveOrEndParty = useCallback(
    (rawCode: string, endForAll: boolean) => {
      const code = normalizeRoomCode(rawCode);
      if (endForAll) {
        dispatchEvent(
          {
            type: 'party_end',
            eventId: makeWatchEventId('pe'),
            roomCode: code,
            byHandle: currentUser.handle,
            ts: Date.now(),
          },
          true
        );
        onToast(`Ended party #${code}`);
      } else {
        setParties((prev) => prev.filter((p) => normalizeRoomCode(p.code) !== code || p.isDefault));
        onToast(`Left party #${code}`);
      }
      setActivePartyCode(DEFAULT_WATCH_PARTY_CODE);
    },
    [currentUser.handle, dispatchEvent, onToast]
  );

  const sendChat = useCallback(
    (text: string, stickerUrl?: string, timestampTagSec?: number) => {
      const code = normalizeRoomCode(activeCodeRef.current);
      const nowIso = new Date().toISOString();
      const optId = `wc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const msg: WatchChatMessage = {
        id: optId,
        authorId: currentUser.id,
        authorName: currentUser.name,
        authorHandle: currentUser.handle,
        text,
        stickerUrl,
        timestampTagSec,
        deliveryStatus: liveUser ? 'sending' : 'sent',
        createdAt: formatClockTime(nowIso),
      };

      // Local + cross-tab sync immediately
      setMessagesByRoom((prev) => ({
        ...prev,
        [code]: reconcileWatchChatMessage(prev[code] || [], msg),
      }));
      try {
        bcRef.current?.postMessage({
          type: 'chat',
          eventId: makeWatchEventId('ch'),
          roomCode: code,
          message: msg,
          ts: Date.now(),
        } satisfies WatchProtocolEvent);
      } catch {
        // ignore
      }

      // Send readable text + sticker token to Progress backend room when signed in
      if (liveUser) {
        const tagPrefix =
          typeof timestampTagSec === 'number'
            ? `@${String(Math.floor(timestampTagSec / 60)).padStart(2, '0')}:${String(
                Math.floor(timestampTagSec % 60)
              ).padStart(2, '0')} `
            : '';
        const encodedBody = encodeStickerMessage(`${tagPrefix}${text}`, stickerUrl);
        if (encodedBody) {
          void sendChatMessageRest({
            room: buildWatchRoomId(code),
            author: liveUser.username,
            body: encodedBody,
          })
            .then((res) => {
              if (res.ok && res.data?.id) {
                const serverMsg = backendMsgToWatchChat(res.data);
                setMessagesByRoom((prev) => {
                  const list = prev[code] || [];
                  const next = reconcileWatchChatMessage(list, serverMsg, {
                    replaceOptimisticId: optId,
                  });
                  return next === list ? prev : { ...prev, [code]: next };
                });
              } else if (!res.ok) {
                setMessagesByRoom((prev) => ({
                  ...prev,
                  [code]: (prev[code] || []).map((m) =>
                    m.id === optId ? { ...m, deliveryStatus: 'failed' } : m
                  ),
                }));
              }
            })
            .catch(() => {
              setMessagesByRoom((prev) => ({
                ...prev,
                [code]: (prev[code] || []).map((m) =>
                  m.id === optId ? { ...m, deliveryStatus: 'failed' } : m
                ),
              }));
            });
        }
      }
    },
    [currentUser, liveUser]
  );

  const ingestBackendWatchMessage = useCallback(
    (msg: BackendChatMessage) => {
      const room = String(msg.room || '');
      if (room !== WATCH_LOBBY_ROOM && !room.startsWith('watch:')) return false;

      const decoded = decodeWatchEvent(msg.body);
      if (decoded) {
        applyEventInternal(decoded, 'remote', msg.time);
        return true;
      }

      if (room.startsWith('watch:') && !isWatchProtocolBody(msg.body)) {
        const code = normalizeRoomCode(room.slice('watch:'.length));
        const mapped = backendMsgToWatchChat(msg);
        setMessagesByRoom((prev) => {
          const list = prev[code] || [];
          const next = reconcileWatchChatMessage(list, mapped);
          return next === list ? prev : { ...prev, [code]: next };
        });
        const isSelf =
          liveUser && (msg.author || '').toLowerCase() === liveUser.username.toLowerCase();
        if (!isSelf && code === normalizeRoomCode(activeCodeRef.current)) {
          playReceiveSound();
        }
      }
      return true;
    },
    [applyEventInternal, liveUser]
  );

  const activeCode = normalizeRoomCode(activePartyCode) || DEFAULT_WATCH_PARTY_CODE;

  return {
    parties,
    activePartyCode: activeCode,
    messages: messagesByRoom[activeCode] || [],
    participants: participantsByRoom[activeCode] || [],
    participantsByRoom,
    latestReaction,
    latestSyncNotice,
    selectOrJoinParty,
    createParty,
    leaveOrEndParty,
    dispatchEvent,
    sendChat,
    ingestBackendWatchMessage,
  };
}
