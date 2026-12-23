import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import {
  CHAT_STICK_BOTTOM_THRESHOLD_PX,
  isNearBottom,
  shouldAutoScrollToBottom,
} from '../utils/chatScroll';

interface UseChatAutoScrollOptions {
  /** Active channel ID or DM thread ID. Switching instantly pins to bottom. */
  scopeKey: string;
  /** Change signal for messages, statuses, receipts, typing indicator, etc. */
  contentKey: string;
  /** When true, the newest message belongs to the current user and should scroll down. */
  lastMessageIsOutgoing?: boolean;
  /** Distance from bottom within which incoming updates keep the view pinned. */
  thresholdPx?: number;
}

export function useChatAutoScroll({
  scopeKey,
  contentKey,
  lastMessageIsOutgoing = false,
  thresholdPx = CHAT_STICK_BOTTOM_THRESHOLD_PX,
}: UseChatAutoScrollOptions) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const stickToBottomRef = useRef(true);
  const forcedScrollRef = useRef(false);
  const prevScopeKeyRef = useRef<string | null>(null);
  const prevContentKeyRef = useRef<string>('');
  const ignoreScrollRef = useRef(false);

  const pinToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    ignoreScrollRef.current = true;
    el.scrollTop = el.scrollHeight;
    window.requestAnimationFrame(() => {
      ignoreScrollRef.current = false;
    });
  }, []);

  const forceScrollToBottom = useCallback(() => {
    stickToBottomRef.current = true;
    forcedScrollRef.current = true;
    pinToBottom();
    window.requestAnimationFrame(() => {
      pinToBottom();
    });
  }, [pinToBottom]);

  const handleScroll = useCallback(() => {
    if (ignoreScrollRef.current) return;
    const el = scrollRef.current;
    if (!el) return;
    stickToBottomRef.current = isNearBottom(
      el.scrollTop,
      el.scrollHeight,
      el.clientHeight,
      thresholdPx
    );
  }, [thresholdPx]);

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const scopeChanged = prevScopeKeyRef.current !== scopeKey;
    const contentChanged = prevContentKeyRef.current !== contentKey;
    prevScopeKeyRef.current = scopeKey;
    prevContentKeyRef.current = contentKey;

    if (scopeChanged) {
      stickToBottomRef.current = true;
    }

    if (
      shouldAutoScrollToBottom({
        scopeChanged,
        forced: forcedScrollRef.current,
        stickToBottom: stickToBottomRef.current,
        lastMessageIsOutgoing: contentChanged && lastMessageIsOutgoing,
      })
    ) {
      forcedScrollRef.current = false;
      stickToBottomRef.current = true;
      pinToBottom();
      const rafId = window.requestAnimationFrame(() => {
        if (stickToBottomRef.current) {
          pinToBottom();
        }
      });
      return () => window.cancelAnimationFrame(rafId);
    }
    forcedScrollRef.current = false;
    return undefined;
  }, [scopeKey, contentKey, lastMessageIsOutgoing, pinToBottom]);

  useEffect(() => {
    const container = scrollRef.current;
    const content = contentRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (stickToBottomRef.current || forcedScrollRef.current) {
        pinToBottom();
      }
    });

    observer.observe(container);
    if (content) {
      observer.observe(content);
    }

    return () => {
      observer.disconnect();
    };
  }, [scopeKey, pinToBottom]);

  return {
    scrollRef,
    contentRef,
    handleScroll,
    forceScrollToBottom,
  };
}
