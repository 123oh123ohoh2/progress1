export const CHAT_STICK_BOTTOM_THRESHOLD_PX = 160;

export function getDistanceFromBottom(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number
): number {
  return Math.max(0, scrollHeight - clientHeight - scrollTop);
}

export function isNearBottom(
  scrollTop: number,
  scrollHeight: number,
  clientHeight: number,
  thresholdPx = CHAT_STICK_BOTTOM_THRESHOLD_PX
): boolean {
  if (scrollHeight <= clientHeight) return true;
  return getDistanceFromBottom(scrollTop, scrollHeight, clientHeight) <= thresholdPx;
}

export function shouldAutoScrollToBottom(options: {
  scopeChanged: boolean;
  forced: boolean;
  stickToBottom: boolean;
  lastMessageIsOutgoing?: boolean;
}): boolean {
  if (options.scopeChanged) return true;
  if (options.forced) return true;
  if (options.lastMessageIsOutgoing) return true;
  return options.stickToBottom;
}
