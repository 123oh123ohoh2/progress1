import type { ReactNode } from 'react';
import {
  BadgeCheck,
  BookOpen,
  Crown,
  Feather,
  FlaskConical,
  HeartHandshake,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { parseSpotifyEmbed, tokenToStickerUrl } from '../utils/backendAdapter';
import { EmoticonHoverBubble } from './EmoticonHoverBubble';

export interface BadgeDefinition {
  id: string;
  label: string;
  description: string;
  imageUrl?: string;
  iconColor?: string;
  canDisplayOnName?: boolean;
}

export const BADGE_DEFINITIONS: Record<string, BadgeDefinition> = {
  reader: {
    id: 'reader',
    label: 'Avid Reader',
    description: 'Enjoys reading entries and exploring the community.',
    iconColor: '#3B82F6',
    canDisplayOnName: true,
  },
  supporter: {
    id: 'supporter',
    label: 'Community Supporter',
    description: 'Leaves thoughtful feedback and encourages others.',
    iconColor: '#EC4899',
    canDisplayOnName: true,
  },
  early_supporter: {
    id: 'early_supporter',
    label: 'Early Supporter',
    description: 'Joined early and playtested during the initial development phase!',
    imageUrl: '/assets/aistudio/asleep_couch_b03da4d1.png',
    canDisplayOnName: true,
  },
  dexterity: {
    id: 'dexterity',
    label: 'Dexterity',
    description: 'Awarded for playing during the Valorant ban on July 4th.',
    imageUrl: '/assets/aistudio/dexterity_27e5fb76.png',
    canDisplayOnName: false,
  },
  '817x2': {
    id: '817x2',
    label: '817x2',
    description: 'Awarded for 817x2, OurSpawn easter egg!',
    imageUrl: '/assets/aistudio/817x2_5f0ed9f0.png',
    canDisplayOnName: true,
  },
  trop: {
    id: 'trop',
    label: 'Trop',
    description: 'Awarded for being a dedicated, early member!',
    imageUrl: '/assets/aistudio/trop_9d9b9b6e.png',
    canDisplayOnName: true,
  },
  jason: {
    id: 'jason',
    label: 'Jason',
    description: 'Awarded for being here.. or is he here?',
    imageUrl: '/assets/aistudio/jason_3ceed75e.png',
    canDisplayOnName: true,
  },
  dolphin_eat: {
    id: 'dolphin_eat',
    label: 'Ate By Dolphin',
    description: 'Awarded for being eaten by a dolphin.',
    imageUrl: '/assets/aistudio/dolphin_eat_a69c06f6.png',
    canDisplayOnName: true,
  },
  creator: {
    id: 'creator',
    label: 'Creator',
    description: 'Awarded for creator contributions.',
    iconColor: '#F59E0B',
    canDisplayOnName: true,
  },
  dark: {
    id: 'dark',
    label: 'Dark',
    description: 'Awarded for being an early supporter, one and only!',
    imageUrl: '/assets/aistudio/dark_4b770c71.png',
    canDisplayOnName: true,
  },
  tester: {
    id: 'tester',
    label: 'Early Tester',
    description: 'Helped test and shape Progress before it launched.',
    imageUrl: '/assets/aistudio/banana_hello_6e477f81.png',
    canDisplayOnName: true,
  },
  verified: {
    id: 'verified',
    label: 'Verified',
    description: 'Verified account.',
    iconColor: '#10B981',
    canDisplayOnName: true,
  },
  mod: {
    id: 'mod',
    label: 'Moderator',
    description: 'Keeps the community safe and on-track.',
    iconColor: '#6366F1',
    canDisplayOnName: true,
  },
  og: {
    id: 'og',
    label: 'OG',
    description: 'One of the very first people on Progress.',
    iconColor: '#EAB308',
    canDisplayOnName: true,
  },
  writer: {
    id: 'writer',
    label: 'Writer',
    description: 'Recognized for exceptional writing on Progress.',
    iconColor: '#8B5CF6',
    canDisplayOnName: true,
  },
  beta_access: {
    id: 'beta_access',
    label: 'Beta Access',
    description: 'Awarded for early access to beta features of website!',
    iconColor: '#A855F7',
    canDisplayOnName: true,
  },
};

export function resolveUserBadges(user?: {
  badges?: string[];
  adminRole?: string;
}): string[] {
  const list = Array.isArray(user?.badges) ? [...user.badges] : [];
  const hasBeta =
    list.includes('beta_access') ||
    list.includes('tester') ||
    user?.adminRole === 'owner';
  if (hasBeta && !list.includes('beta_access')) {
    list.push('beta_access');
  }
  return list;
}

export function renderBadgeVisual(badgeId: string, sizePx = 18): ReactNode {
  const def = BADGE_DEFINITIONS[badgeId];
  if (!def) return null;

  if (def.imageUrl) {
    return (
      <img
        src={def.imageUrl}
        alt={def.label}
        style={{ width: sizePx, height: sizePx }}
        className="object-contain select-none shrink-0"
        draggable={false}
      />
    );
  }

  const iconProps = {
    size: Math.max(13, Math.round(sizePx * 0.85)),
    style: { color: def.iconColor || 'var(--studio-accent)' },
    className: 'shrink-0',
  };

  switch (badgeId) {
    case 'verified':
      return <BadgeCheck {...iconProps} />;
    case 'mod':
      return <ShieldCheck {...iconProps} />;
    case 'og':
      return <Star {...iconProps} className="shrink-0 fill-current" />;
    case 'writer':
      return <Feather {...iconProps} />;
    case 'reader':
      return <BookOpen {...iconProps} />;
    case 'supporter':
      return <HeartHandshake {...iconProps} />;
    case 'creator':
      return <Crown {...iconProps} className="shrink-0 fill-current" />;
    case 'beta_access':
      return <FlaskConical {...iconProps} />;
    default:
      return <Star {...iconProps} />;
  }
}

export function DisplayBadgeIcon({
  badgeId,
  size = 18,
}: {
  badgeId?: string | null;
  size?: number;
}) {
  if (
    !badgeId ||
    !BADGE_DEFINITIONS[badgeId] ||
    BADGE_DEFINITIONS[badgeId].canDisplayOnName === false
  ) {
    return null;
  }
  const def = BADGE_DEFINITIONS[badgeId];

  return (
    <span
      className="group/badge relative inline-flex items-center justify-center align-middle ml-1 cursor-help shrink-0"
      aria-label={def.label}
      tabIndex={0}
    >
      {renderBadgeVisual(badgeId, size)}
      <span
        role="tooltip"
        className="pointer-events-none opacity-0 group-hover/badge:opacity-100 group-focus-within/badge:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-[80] w-52 p-2.5 rounded-xl border shadow-lg text-left"
        style={{
          backgroundColor: 'var(--studio-surface)',
          borderColor: 'var(--studio-border)',
          color: 'var(--studio-ink)',
        }}
      >
        <span className="flex items-center gap-1.5 text-xs font-semibold">
          {renderBadgeVisual(badgeId, 16)}
          <span>{def.label}</span>
        </span>
        <span
          className="block text-[11px] font-normal leading-snug mt-1"
          style={{ color: 'var(--studio-ink-muted)' }}
        >
          {def.description}
        </span>
      </span>
    </span>
  );
}

export function BadgeInventory({
  badges,
  activeDisplayBadge,
  interactive = false,
  onSelectDisplayBadge,
}: {
  badges?: string[];
  activeDisplayBadge?: string | null;
  interactive?: boolean;
  onSelectDisplayBadge?: (badgeId: string) => void;
}) {
  const validBadges = (badges || []).filter((id) => Boolean(BADGE_DEFINITIONS[id]));
  if (validBadges.length === 0) {
    return (
      <p className="text-xs" style={{ color: 'var(--studio-ink-muted)' }}>
        No badges earned yet.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap gap-2.5">
      {validBadges.map((id) => {
        const def = BADGE_DEFINITIONS[id];
        const isActive = activeDisplayBadge === id;
        const canDisplay = def.canDisplayOnName !== false;

        return (
          <div key={id} className="group/badgeitem relative">
            <button
              type="button"
              disabled={!interactive}
              onClick={() => interactive && onSelectDisplayBadge?.(id)}
              aria-pressed={isActive}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium studio-smooth ${
                interactive ? 'cursor-pointer hover:-translate-y-0.5' : 'cursor-default'
              }`}
              style={{
                backgroundColor: isActive
                  ? 'var(--studio-surface-muted)'
                  : 'var(--studio-surface)',
                borderColor: isActive ? 'var(--studio-accent)' : 'var(--studio-border)',
                boxShadow: isActive ? '0 0 0 1px var(--studio-accent)' : undefined,
              }}
            >
              {renderBadgeVisual(id, 22)}
              <span>{def.label}</span>
              {isActive && (
                <span
                  className="text-[10px] font-mono-tabular uppercase tracking-wider font-semibold"
                  style={{ color: 'var(--studio-accent)' }}
                >
                  Shown
                </span>
              )}
            </button>

            <div
              role="tooltip"
              className="pointer-events-none opacity-0 group-hover/badgeitem:opacity-100 group-focus-within/badgeitem:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-56 p-2.5 rounded-xl border shadow-lg text-left"
              style={{
                backgroundColor: 'var(--studio-surface)',
                borderColor: 'var(--studio-border)',
                color: 'var(--studio-ink)',
              }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                {renderBadgeVisual(id, 18)}
                <span>{def.label}</span>
              </div>
              <p
                className="text-[11px] leading-snug mt-1"
                style={{ color: 'var(--studio-ink-muted)' }}
              >
                {def.description}
              </p>
              {!canDisplay && (
                <p className="text-[10px] mt-1.5 text-amber-500">
                  This badge can&apos;t be displayed beside your name.
                </p>
              )}
              {interactive && canDisplay && (
                <p className="text-[10px] mt-1.5" style={{ color: 'var(--studio-accent)' }}>
                  {isActive ? 'Click to hide from name' : 'Click to show beside your name'}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function RichBioText({ text }: { text: string }) {
  const tokenRe = /(:[a-z0-9_]+:|https?:\/\/[^\s<]+)/gi;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith(':') && token.endsWith(':')) {
      const url = tokenToStickerUrl(token.slice(1, -1));
      if (url) {
        nodes.push(
          <EmoticonHoverBubble
            key={`bio-stk-${keyIdx++}`}
            src={url}
            token={token}
            alt={token}
            className="w-5 h-5 object-contain block"
            wrapperClassName="inline-flex items-center align-text-bottom mx-0.5"
          />
        );
      } else {
        nodes.push(token);
      }
    } else {
      nodes.push(
        <a
          key={`bio-lnk-${keyIdx++}`}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:opacity-80 break-all"
          style={{ color: 'var(--studio-accent)' }}
        >
          {token}
        </a>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <>{nodes}</>;
}

export function SpotifyEmbedCard({ spotifyUrl }: { spotifyUrl?: string | null }) {
  const parsed = parseSpotifyEmbed(spotifyUrl);
  if (!parsed) return null;

  return (
    <div
      className="rounded-xl overflow-hidden border"
      style={{
        borderColor: 'var(--studio-border)',
        backgroundColor: 'var(--studio-surface-muted)',
      }}
    >
      <iframe
        src={parsed.embedUrl}
        width="100%"
        height={parsed.height}
        loading="lazy"
        allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
        title="Spotify featured track"
        className="block border-0"
      />
    </div>
  );
}
