import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createChatWebSocket,
  fetchRoomMessages,
  getAuthToken,
  sendChatMessageRest,
} from '../services/progressApi';
import type { MakerProfile } from '../types/studio';
import type { BackendChatMessage, BackendUser } from '../utils/backendAdapter';
import {
  COMMENTING_TTL_MS,
  POST_ACTIVITY_ROOM,
  decodeCommentingEvent,
  encodeCommentingEvent,
  makeCommentingEventId,
  pruneCommentingMap,
  reconcileCommentingMap,
  type CommentingPresenceUser,
  type CommentingProtocolEvent,
} from '../utils/commentPresence';

const BROADCAST_CHANNEL_NAME = 'progress:post-activity:v1';
const PRUNE_INTERVAL_MS = 1_500;
const REST_POLL_MS = 3_000;

interface UsePostCommentingPresenceOptions {
  currentUser: MakerProfile;
  liveUser: BackendUser | null;
  enabled: boolean;
}

export function usePostCommentingPresence({
  currentUser,
  liveUser,
  enabled,
}: UsePostCommentingPresenceOptions) {
  const [commentersByPinId, setCommentersByPinId] = useState<
    Record<string, CommentingPresenceUser[]>
  >({});

  const sessionIdRef = useRef<string>(
    `tab-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  );
  const bcRef = useRef<BroadcastChannel | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const seenEventsRef = useRef<Set<string>>(new Set());
  const currentUserRef = useRef(currentUser);
  const liveUserRef = useRef(liveUser);
  currentUserRef.current = currentUser;
  liveUserRef.current = liveUser;

  const markSeen = useCallback((eventId: string): boolean => {
    if (!eventId) return false;
    if (seenEventsRef.current.has(eventId)) return true;
    seenEventsRef.current.add(eventId);
    if (seenEventsRef.current.size > 1000) {
      const oldest = seenEventsRef.current.values().next().value;
      if (oldest) seenEventsRef.current.delete(oldest);
    }
    return false;
  }, []);

  const applyEvent = useCallback(
    (event: CommentingProtocolEvent, serverTimeIso?: string | null) => {
      if (markSeen(event.eventId)) return;
      const parsedServerMs = serverTimeIso ? Date.parse(serverTimeIso) : NaN;
      const effectiveTs =
        Number.isFinite(parsedServerMs) && parsedServerMs > 0
          ? Math.min(Date.now(), parsedServerMs)
          : event.ts;

      setCommentersByPinId((prev) =>
        reconcileCommentingMap(
          prev,
          { ...event, ts: effectiveTs },
          {
            selfSessionId: sessionIdRef.current,
            nowMs: Date.now(),
            ttlMs: COMMENTING_TTL_MS,
          }
        )
      );
    },
    [markSeen]
  );

  // Local cross-tab sync via BroadcastChannel
  useEffect(() => {
    if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    const bc = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
    bcRef.current = bc;
    bc.onmessage = (ev: MessageEvent<CommentingProtocolEvent>) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      applyEvent(ev.data);
    };
    return () => {
      bc.close();
      bcRef.current = null;
    };
  }, [applyEvent]);

  // Periodically expire silent commenting entries
  useEffect(() => {
    const timer = window.setInterval(() => {
      setCommentersByPinId((prev) => {
        if (Object.keys(prev).length === 0) return prev;
        return pruneCommentingMap(prev, Date.now(), COMMENTING_TTL_MS);
      });
    }, PRUNE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, []);

  // Backend real-time room WebSocket + gentle poll when Explore / modal is active
  useEffect(() => {
    if (!enabled) return;
    let closed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const token = getAuthToken();
    const connectWs = () => {
      if (closed || !liveUser || !token) return;
      try {
        const socket = createChatWebSocket(POST_ACTIVITY_ROOM, token);
        ws = socket;
        wsRef.current = socket;
        socket.addEventListener('message', (ev) => {
          if (closed) return;
          try {
            const payload = JSON.parse(String(ev.data)) as {
              type?: string;
              message?: BackendChatMessage;
            };
            if (payload.type === 'message' && payload.message?.body) {
              const decoded = decodeCommentingEvent(payload.message.body);
              if (decoded) {
                applyEvent(decoded, payload.message.time);
              }
            }
          } catch {
            // ignore malformed frames
          }
        });
        socket.addEventListener('close', () => {
          if (wsRef.current === socket) wsRef.current = null;
          if (!closed) {
            reconnectTimer = window.setTimeout(connectWs, 4000);
          }
        });
      } catch {
        // polling covers transient WS errors
      }
    };
    connectWs();

    const pollRoom = async () => {
      if (closed || document.hidden) return;
      const msgs = await fetchRoomMessages(POST_ACTIVITY_ROOM, 25).catch(() => null);
      if (closed || !msgs) return;
      for (const m of msgs) {
        const decoded = decodeCommentingEvent(m.body);
        if (decoded) {
          applyEvent(decoded, m.time);
        }
      }
    };
    void pollRoom();
    const pollTimer = window.setInterval(() => {
      void pollRoom();
    }, REST_POLL_MS);

    return () => {
      closed = true;
      window.clearInterval(pollTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      try {
        ws?.close();
      } catch {
        // ignore
      }
      if (wsRef.current === ws) wsRef.current = null;
    };
  }, [enabled, liveUser?.username, applyEvent]);

  const reportCommentingActivity = useCallback(
    (pinId: string, active: boolean) => {
      if (!pinId) return;
      const u = currentUserRef.current;
      const event: CommentingProtocolEvent = {
        eventId: makeCommentingEventId(),
        pinId,
        handle: u.handle,
        name: u.name,
        avatarColor: u.avatarColor,
        avatarInitials: u.avatarInitials,
        ...(u.avatarImageUrl ? { avatarImageUrl: u.avatarImageUrl } : {}),
        ...(u.avatarSticker ? { avatarSticker: u.avatarSticker } : {}),
        sessionId: sessionIdRef.current,
        active,
        ts: Date.now(),
      };
      markSeen(event.eventId);

      try {
        bcRef.current?.postMessage(event);
      } catch {
        // ignore BroadcastChannel failures
      }

      const token = getAuthToken();
      const lu = liveUserRef.current;
      if (!lu || !token) return;

      const encoded = encodeCommentingEvent(event);
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        try {
          ws.send(
            JSON.stringify({
              type: 'send',
              room: POST_ACTIVITY_ROOM,
              author: lu.username,
              body: encoded,
              replyTo: null,
            })
          );
          return;
        } catch {
          // fall through to REST
        }
      }
      void sendChatMessageRest({
        room: POST_ACTIVITY_ROOM,
        author: lu.username,
        body: encoded,
      }).catch(() => {});
    },
    [markSeen]
  );

  return {
    commentersByPinId,
    reportCommentingActivity,
  };
}
