import { LOGO_COMPANION_STICKER } from '../data/stickers';

export const BASE_DOCUMENT_TITLE = 'Progress — Build Journal & Studio';
export const DEFAULT_FAVICON_URL = LOGO_COMPANION_STICKER;

export function formatTabUnreadCount(unreadCount: number): string {
  const safe = Math.max(0, Math.floor(unreadCount));
  if (safe === 0) return '';
  return safe > 99 ? '99+' : String(safe);
}

export function formatTabTitle(
  unreadCount: number,
  baseTitle = BASE_DOCUMENT_TITLE
): string {
  const label = formatTabUnreadCount(unreadCount);
  return label ? `(${label}) ${baseTitle}` : baseTitle;
}

export function buildTabFaviconDataUrl(
  unreadCount: number,
  accentColor = '#D9482B'
): string {
  const safeCount = Math.max(0, Math.floor(unreadCount));
  const badgeText = formatTabUnreadCount(safeCount);
  const cleanAccent = /^#[0-9a-f]{3,8}$/i.test(accentColor.trim())
    ? accentColor.trim()
    : '#D9482B';

  const badgeMarkup = badgeText
    ? `<circle cx="48" cy="16" r="14" fill="#ef4444" stroke="#ffffff" stroke-width="2.5"/>` +
      `<text x="48" y="20.5" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="${
        badgeText.length >= 3 ? '10.5' : badgeText.length === 2 ? '12.5' : '14'
      }" font-weight="800" fill="#ffffff">${badgeText}</text>`
    : '';

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
    `<rect x="4" y="8" width="52" height="52" rx="14" fill="#1b1a18"/>` +
    `<rect x="4" y="8" width="52" height="52" rx="14" fill="none" stroke="${cleanAccent}" stroke-opacity="0.45" stroke-width="2"/>` +
    `<text x="30" y="43" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="700" fill="#faf9f7">p</text>` +
    badgeMarkup +
    `</svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

let cachedLogoImage: HTMLImageElement | null = null;
let cachedLogoReady = false;
let latestOptions: { unreadCount: number; accentColor?: string } = { unreadCount: 0 };
let lastAppliedKey = '';

function ensureIconLink(): HTMLLinkElement {
  let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  return link;
}

function renderTwoCatsCanvasFavicon(unreadCount: number): string | null {
  if (typeof document === 'undefined' || !cachedLogoImage || !cachedLogoReady) {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, 64, 64);
    const pad = unreadCount > 0 ? 4 : 2;
    const size = 64 - pad * 2;
    ctx.drawImage(cachedLogoImage, 0, pad, size, size);

    const badgeText = formatTabUnreadCount(unreadCount);
    if (badgeText) {
      const cx = 47;
      const cy = 17;
      const r = 15;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${
        badgeText.length >= 3 ? 12 : badgeText.length === 2 ? 15 : 17
      }px system-ui, -apple-system, sans-serif`;
      ctx.fillText(badgeText, cx, cy + 1);
    }

    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function applyFaviconIcon(unreadCount: number, accentColor?: string): void {
  const link = ensureIconLink();
  if (unreadCount <= 0) {
    link.type = 'image/png';
    link.href = DEFAULT_FAVICON_URL;
    return;
  }

  const canvasUrl = renderTwoCatsCanvasFavicon(unreadCount);
  if (canvasUrl) {
    link.type = 'image/png';
    link.href = canvasUrl;
  } else {
    link.type = 'image/svg+xml';
    link.href = buildTabFaviconDataUrl(unreadCount, accentColor);
  }
}

function preloadTwoCatsLogo(): void {
  if (typeof Image === 'undefined' || cachedLogoImage) return;
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    cachedLogoReady = true;
    applyFaviconIcon(latestOptions.unreadCount, latestOptions.accentColor);
  };
  img.src = DEFAULT_FAVICON_URL;
  cachedLogoImage = img;
}

export function updateBrowserTabBadge(options: {
  unreadCount: number;
  accentColor?: string;
  baseTitle?: string;
}): void {
  if (typeof document === 'undefined') return;
  const safeUnread = Math.max(0, Math.floor(options.unreadCount || 0));
  latestOptions = { unreadCount: safeUnread, accentColor: options.accentColor };
  preloadTwoCatsLogo();

  const nextTitle = formatTabTitle(safeUnread, options.baseTitle);
  if (document.title !== nextTitle) {
    document.title = nextTitle;
  }

  const key = `${safeUnread > 99 ? '99+' : safeUnread}::${options.accentColor || ''}::${
    cachedLogoReady ? 'png' : 'svg'
  }`;
  if (key === lastAppliedKey) return;
  lastAppliedKey = key;

  applyFaviconIcon(safeUnread, options.accentColor);
}
