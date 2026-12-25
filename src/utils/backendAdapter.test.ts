import assert from 'node:assert/strict';
import test from 'node:test';
import {
  appendOptimisticDmMessage,
  applyDmReadReceiptEvent,
  buildSafeRichPostHtml,
  encodeStickerMessage,
  extractBackendLastActive,
  extractStickerFromText,
  formatClockTime,
  formatCompactRelativeTime,
  formatInstagramLastActive,
  getActiveMentionQuery,
  htmlToReadableText,
  isDirectMessageBackendNotification,
  makeDmRoomId,
  mapBackendCommentToPinComment,
  mapBackendConversationToDmThread,
  mapBackendMessageToChannelMessage,
  mapBackendNotification,
  mapBackendPostToPin,
  mapBackendUserToMaker,
  markOptimisticDmMessageFailed,
  mergeConversationsReadSnapshot,
  mergeDmThreadReadState,
  normalizeBackendCategory,
  normalizePresenceStatus,
  normalizeRobloxPresence,
  parseBackendPostContent,
  parsePresenceTimestampMs,
  parseRichMessageSegments,
  pickNewestTimestamp,
  reconcileIncomingDmMessage,
  removeDmMessage,
  resolveReactionEmoticon,
  retryOptimisticDmMessage,
  stickerUrlToToken,
  textToSafeHtml,
  toggleMessageReactionList,
} from './backendAdapter';
import {
  BASE_DOCUMENT_TITLE,
  buildTabFaviconDataUrl,
  DEFAULT_FAVICON_URL,
  formatTabTitle,
  formatTabUnreadCount,
} from './tabBadge';
import {
  createInitialDmGame,
  createInitialElevatorState,
  encodeDmGame,
  extractDmGameFromText,
  getDmGamePreviewText,
  updateElevatorGameState,
} from './dmGames';

test('stickerUrlToToken and extractStickerFromText round-trip studio stickers', () => {
  const sharkUrl = '/assets/aistudio/sharkcat_f2075640.png';
  assert.equal(stickerUrlToToken(sharkUrl), ':sharkcat:');

  const encoded = encodeStickerMessage('nice table!', sharkUrl);
  assert.equal(encoded, 'nice table! :sharkcat:');

  const decoded = extractStickerFromText(encoded);
  assert.equal(decoded.cleanText, 'nice table!');
  assert.equal(decoded.stickerUrl, sharkUrl);
});

test('extractStickerFromText maps :817x2: alias to cozy duo sticker', () => {
  const decoded = extractStickerFromText('cozy :817x2:');
  assert.equal(decoded.cleanText, 'cozy');
  assert.equal(decoded.stickerUrl, '/assets/aistudio/817x2_5f0ed9f0.png');
});

test('htmlToReadableText strips tags safely and decodes entities', () => {
  const html = '<p>Hello &mdash; world</p><h2>Next</h2><blockquote>Keep shipping</blockquote>';
  const plain = htmlToReadableText(html);
  assert.ok(plain.includes('Hello — world'));
  assert.ok(plain.includes('Next'));
  assert.ok(plain.includes('Keep shipping'));
  assert.ok(!plain.includes('<'));
});

test('textToSafeHtml escapes raw HTML tags', () => {
  const html = textToSafeHtml('Line <script>alert(1)</script>\n\nSecond');
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('<script>'));
});

test('parseBackendPostContent extracts inline images, YouTube embeds, and ignores unsafe iframes', () => {
  const html =
    '<h2>Tour</h2><div>First look</div><img src="https://czzpjylbgqlflefxgtjh.supabase.co/storage/v1/object/public/progress/a.jpg" /><iframe src="https://www.youtube-nocookie.com/embed/xXQNdUpCQzw"></iframe><iframe src="https://evil.example.com/phish"></iframe><img src="javascript:alert(1)" />';
  const parsed = parseBackendPostContent(html);
  assert.equal(parsed.inlineImages.length, 1);
  assert.equal(
    parsed.inlineImages[0],
    'https://czzpjylbgqlflefxgtjh.supabase.co/storage/v1/object/public/progress/a.jpg'
  );
  assert.ok(parsed.blocks.some((b) => b.type === 'heading' && b.text === 'Tour'));
  assert.ok(parsed.blocks.some((b) => b.type === 'image'));
  assert.ok(parsed.blocks.some((b) => b.type === 'embed' && b.kind === 'youtube'));
  assert.equal(
    parsed.blocks.filter((b) => b.type === 'embed').length,
    1
  );
});

test('buildSafeRichPostHtml embeds extra photos safely and mapBackendPostToPin preserves galleryImages', () => {
  const html = buildSafeRichPostHtml('Apartment tour', [
    'https://example.com/room1.jpg',
    'javascript:bad()',
  ]);
  assert.ok(html.includes('https://example.com/room1.jpg'));
  assert.ok(!html.includes('javascript:'));

  const pin = mapBackendPostToPin(
    {
      id: 'p-live',
      author: 'own',
      title: 'what a good night',
      cover: 'https://example.com/cover.jpg',
      content: html,
      category: 'spam',
    },
    'own'
  );
  assert.equal(pin.isLivePost, true);
  assert.deepEqual(pin.galleryImages, [
    'https://example.com/cover.jpg',
    'https://example.com/room1.jpg',
  ]);
  assert.equal(pin.category, 'random');
});

test('mapBackendPostToPin normalizes category, likes, and visualType', () => {
  const pin = mapBackendPostToPin(
    {
      id: 'p1',
      author: 'mara',
      title: 'Table build',
      date: '2026-06-14',
      cover: 'https://example.com/table.jpg',
      excerpt: 'Oak door table',
      likes: 12,
      likedBy: ['own'],
      category: 'Creative',
    },
    'own'
  );
  assert.equal(pin.category, 'creative');
  assert.equal(pin.visualType, 'image');
  assert.equal(pin.likedByMe, true);
  assert.equal(pin.authorId, 'mara');
  assert.equal(normalizeBackendCategory('unknown'), 'random');
});

test('makeDmRoomId sorts usernames deterministically', () => {
  assert.equal(makeDmRoomId('zeta', 'alpha'), 'dm:alpha:zeta');
  assert.equal(makeDmRoomId('alpha', 'zeta'), 'dm:alpha:zeta');
});

test('chat mappers preserve imageUrl separately from stickers alongside replyTo, songData, and gameData', () => {
  const chMsg = mapBackendMessageToChannelMessage(
    {
      id: 'm-1',
      room: 'global',
      author: 'alex',
      msgType: 'song',
      body: 'listening now',
      image: 'https://example.com/photo.jpg',
      replyTo: { id: 'm-0', author: 'mara', body: 'what track?' },
      songData: { name: 'Nights', artists: 'Frank Ocean' },
      time: '2026-12-17T18:00:00Z',
    },
    'own'
  );
  assert.equal(chMsg.imageUrl, 'https://example.com/photo.jpg');
  assert.equal(chMsg.stickerUrl, undefined);
  assert.equal(chMsg.replyTo?.author, 'mara');
  assert.equal(chMsg.songData?.name, 'Nights');

  const dm = mapBackendConversationToDmThread(
    { room: 'dm:alex:own', with: 'alex' },
    [
      {
        id: 'm-2',
        room: 'dm:alex:own',
        author: 'own',
        msgType: 'game',
        body: '🎮 Would you rather…',
        gameData: {
          gameType: 'wyr',
          prompt: 'Would you rather…',
          optionA: 'Coffee',
          optionB: 'Tea',
        },
        time: '2026-12-17T18:05:00Z',
      },
    ]
  );
  assert.equal(dm.messages[0]?.msgType, 'game');
  assert.equal(dm.messages[0]?.gameData?.optionA, 'Coffee');
});

test('formatInstagramLastActive formats online and offline last-active timestamps like Instagram', () => {
  const now = Date.parse('2026-12-18T12:00:00Z');
  assert.equal(formatInstagramLastActive({ online: true }, now), 'Active now');
  assert.equal(
    formatInstagramLastActive({ online: true, statusText: 'away' }, now),
    'Away'
  );
  assert.equal(
    formatInstagramLastActive(
      { online: false, lastActive: '2026-12-18T11:55:00Z' },
      now
    ),
    'Active 5m ago'
  );
  assert.equal(
    formatInstagramLastActive(
      { online: false, lastActive: '2026-12-18T09:00:00Z' },
      now
    ),
    'Active 3h ago'
  );
  assert.equal(
    formatInstagramLastActive(
      { online: false, lastActive: '2026-12-17T11:00:00Z' },
      now
    ),
    'Active yesterday'
  );
  assert.equal(
    formatInstagramLastActive({ online: false, statusText: 'last seen 1h ago' }, now),
    'Active 1h ago'
  );
  assert.equal(
    formatInstagramLastActive(
      { online: false, lastActive: now - 4 * 60_000 },
      now
    ),
    'Active 4m ago'
  );
  assert.equal(
    formatInstagramLastActive(
      { online: false, lastActive: String(Math.floor((now - 12 * 60_000) / 1000)) },
      now
    ),
    'Active 12m ago'
  );
  assert.equal(
    formatInstagramLastActive(
      { online: false, lastActive: '2026-12-08T12:00:00Z' },
      now
    ),
    'Active 10d ago'
  );
  assert.ok(!Number.isNaN(parsePresenceTimestampMs(1734523200)));
  assert.equal(
    extractBackendLastActive({ lastSeenAt: '2026-12-18T11:56:00Z' }),
    '2026-12-18T11:56:00.000Z'
  );
  assert.equal(
    pickNewestTimestamp('2026-12-18T10:00:00Z', '2026-12-18T11:56:00Z'),
    '2026-12-18T11:56:00.000Z'
  );
  const mappedPeer = mapBackendUserToMaker(
    { id: 'u-1', username: 'Alex', last_seen: '2026-12-18T11:56:00Z' },
    null,
    { alex: 'online' }
  );
  assert.equal(mappedPeer.online, true);
  assert.equal(mappedPeer.lastActive, '2026-12-18T11:56:00.000Z');
  const dmWithIso = mapBackendConversationToDmThread(
    { room: 'dm:alex:sora', with: 'alex' },
    [{ id: 'm1', room: 'dm:alex:sora', author: 'alex', body: 'yo', time: '2026-12-18T11:56:00Z' }],
    'sora'
  );
  assert.equal(dmWithIso.messages[0]?.createdAtIso, '2026-12-18T11:56:00Z');
});

test('parseRichMessageSegments splits @username mentions and URLs accurately without false positives', () => {
  const segments = parseRichMessageSegments(
    'Hey @kaelen, check https://progressing.online/u/nadia with @nadia.v2.'
  );
  assert.deepEqual(segments, [
    { type: 'text', text: 'Hey ' },
    { type: 'mention', handle: 'kaelen' },
    { type: 'text', text: ', check ' },
    { type: 'url', url: 'https://progressing.online/u/nadia' },
    { type: 'text', text: ' with ' },
    { type: 'mention', handle: 'nadia.v2' },
    { type: 'text', text: '.' },
  ]);

  const emailSegments = parseRichMessageSegments('reach out to sora@example.com');
  assert.equal(
    emailSegments.some((s) => s.type === 'mention'),
    false
  );
});

test('getActiveMentionQuery detects active @mention autocomplete queries', () => {
  assert.deepEqual(getActiveMentionQuery('hello @kae'), {
    query: 'kae',
    startIndex: 6,
    endIndex: 10,
  });
  assert.deepEqual(getActiveMentionQuery('@'), {
    query: '',
    startIndex: 0,
    endIndex: 1,
  });
  assert.equal(getActiveMentionQuery('email@domain.com'), null);
  assert.equal(getActiveMentionQuery('hello world'), null);
});

test('mapBackendConversationToDmThread resolves seenByPeer from readBy or seen', () => {
  const dm = mapBackendConversationToDmThread(
    { room: 'dm:alex:own', with: 'alex' },
    [
      {
        id: 'm-seen',
        room: 'dm:alex:own',
        author: 'own',
        body: 'did you see this?',
        readBy: ['own', 'alex'],
        time: '2026-12-18T10:00:00Z',
      },
      {
        id: 'm-unseen',
        room: 'dm:alex:own',
        author: 'own',
        body: 'hello?',
        readBy: ['own'],
        time: '2026-12-18T10:05:00Z',
      },
    ],
    'own'
  );
  assert.equal(dm.messages[0]?.seenByPeer, true);
  assert.equal(dm.messages[1]?.seenByPeer, false);
});

test('normalizeRobloxPresence handles in-game, hidden game, Studio, online, and null presence', () => {
  assert.equal(normalizeRobloxPresence(null), null);

  const inGameNamed = normalizeRobloxPresence({
    connected: true,
    robloxUsername: 'o_whr',
    profileUrl: 'https://www.roblox.com/users/286207097/profile',
    presence: {
      inGame: true,
      gameName: 'Adopt Me!',
      placeId: 920587237,
    },
  });
  assert.equal(inGameNamed?.state, 'in_game');
  assert.equal(inGameNamed?.gameName, 'Adopt Me!');
  assert.equal(inGameNamed?.inlineLabel, 'Playing Adopt Me!');
  assert.equal(inGameNamed?.gameUrl, 'https://www.roblox.com/games/920587237');

  const inGameHidden = normalizeRobloxPresence({
    connected: true,
    robloxUsername: 'o_whr',
    presence: {
      userPresenceType: 2,
      lastLocation: 'Playing',
    },
  });
  assert.equal(inGameHidden?.state, 'in_game');
  assert.equal(inGameHidden?.gameName, null);
  assert.equal(inGameHidden?.inlineLabel, 'Playing Roblox');

  const inStudio = normalizeRobloxPresence({
    connected: true,
    presence: {
      userPresenceType: 3,
      lastLocation: 'My Obby Place',
    },
  });
  assert.equal(inStudio?.state, 'in_studio');
  assert.equal(inStudio?.inlineLabel, 'In Roblox Studio — My Obby Place');

  const onlineWeb = normalizeRobloxPresence({
    connected: true,
    presence: {
      userPresenceType: 1,
      lastLocation: 'Website',
    },
  });
  assert.equal(onlineWeb?.state, 'online');
  assert.equal(onlineWeb?.inlineLabel, 'Online on Roblox');

  const offlineNull = normalizeRobloxPresence({
    connected: true,
    robloxUsername: 'o_whr',
    presence: null,
  });
  assert.equal(offlineNull?.state, 'offline');
  assert.equal(offlineNull?.inlineLabel, null);
});

test('formatClockTime converts 24-hour and ISO times into 12-hour AM/PM format', () => {
  assert.equal(formatClockTime('14:09'), '2:09 PM');
  assert.equal(formatClockTime('09:20'), '9:20 AM');
  assert.equal(formatClockTime('00:05'), '12:05 AM');
  assert.equal(formatClockTime('12:30'), '12:30 PM');
  assert.equal(formatClockTime('Yesterday'), 'Yesterday');
  assert.equal(formatClockTime('2:09 pm'), '2:09 PM');
  assert.match(formatClockTime('2026-12-18T15:07:00Z'), /^\d{1,2}:07 (AM|PM)$/);
});

test('formatCompactRelativeTime outputs short Instagram-style row timestamps', () => {
  const base = Date.parse('2026-12-24T20:00:00Z');
  assert.equal(formatCompactRelativeTime('2026-12-24T19:59:30Z', base), 'now');
  assert.equal(formatCompactRelativeTime('2026-12-24T19:55:00Z', base), '5m');
  assert.equal(formatCompactRelativeTime('2026-12-24T17:00:00Z', base), '3h');
  assert.equal(formatCompactRelativeTime('2026-12-22T20:00:00Z', base), '2d');
  assert.equal(formatCompactRelativeTime('2026-12-10T20:00:00Z', base), '2w');
  assert.equal(formatCompactRelativeTime('2026-10-20T20:00:00Z', base), '2mo');
  assert.equal(formatCompactRelativeTime('2025-12-01T20:00:00Z', base), '1y');
  assert.equal(formatCompactRelativeTime('invalid', base), '');
  assert.equal(formatCompactRelativeTime(undefined, base), '');
});

test('mapBackendConversationToDmThread resolves seenBy, isRead, readAt, case-insensitive readers, and peerLastReadAt cursor', () => {
  const dm = mapBackendConversationToDmThread(
    {
      room: 'dm:Alex:Own',
      with: 'Alex',
      lastReadBy: { alex: '2026-12-18T10:02:00Z' },
    },
    [
      {
        id: 'm-cursor',
        room: 'dm:Alex:Own',
        author: 'Own',
        body: 'covered by cursor',
        time: '2026-12-18T10:01:00Z',
      },
      {
        id: 'm-seenby',
        room: 'dm:Alex:Own',
        author: 'Own',
        body: 'seenBy list',
        seenBy: ['own', 'ALEX'],
        readAt: '14:09',
        time: '2026-12-18T10:05:00Z',
      },
      {
        id: 'm-isread',
        room: 'dm:Alex:Own',
        author: 'Own',
        body: 'isRead boolean',
        isRead: true,
        time: '2026-12-18T10:06:00Z',
      },
      {
        id: 'm-unread',
        room: 'dm:Alex:Own',
        author: 'Own',
        body: 'still unread',
        seenBy: ['OWN'],
        time: '2026-12-18T10:10:00Z',
      },
    ],
    'own'
  );
  assert.equal(dm.messages[0]?.seenByPeer, true);
  assert.match(dm.messages[0]?.seenAt || '', /^\d{1,2}:02 (AM|PM)$/);
  assert.equal(dm.messages[1]?.seenByPeer, true);
  assert.equal(dm.messages[1]?.seenAt, '2:09 PM');
  assert.equal(dm.messages[2]?.seenByPeer, true);
  assert.equal(dm.messages[3]?.seenByPeer, false);
});

test('mergeDmThreadReadState preserves local seenByPeer/seenAt and upgrades false to true', () => {
  const existing = {
    id: 'dm:alex:own',
    participantId: 'alex',
    unreadCount: 0,
    lastReadAt: '2:10 PM',
    messages: [
      { id: 'm1', senderId: 'own', text: 'first', createdAt: '2:00 PM', seenByPeer: true, seenAt: '2:05 PM' },
      { id: 'm2', senderId: 'own', text: 'second', createdAt: '2:06 PM', seenByPeer: false },
    ],
  };
  const incoming = {
    id: 'dm:alex:own',
    participantId: 'alex',
    unreadCount: 0,
    messages: [
      { id: 'm1', senderId: 'own', text: 'first', createdAt: '2:00 PM', seenByPeer: false },
      { id: 'm2', senderId: 'own', text: 'second', createdAt: '2:06 PM', seenByPeer: true, seenAt: '2:11 PM' },
      { id: 'm3', senderId: 'alex', text: 'reply', createdAt: '2:12 PM', seenByPeer: false },
    ],
  };
  const merged = mergeDmThreadReadState(existing, incoming);
  assert.equal(merged.lastReadAt, '2:10 PM');
  assert.equal(merged.messages[0]?.seenByPeer, true);
  assert.equal(merged.messages[0]?.seenAt, '2:05 PM');
  assert.equal(merged.messages[1]?.seenByPeer, true);
  assert.equal(merged.messages[1]?.seenAt, '2:11 PM');
  assert.equal(merged.messages[2]?.id, 'm3');
});

test('mapBackendCommentToPinComment preserves imageUrl separately from stickerUrl', () => {
  const withImageAndSticker = mapBackendCommentToPinComment(
    {
      id: 'c-img',
      postId: 'p-1',
      author: 'kaelen',
      body: 'fresh print :sharkcat:',
      image: 'https://example.com/comment-photo.jpg',
      time: '2026-12-20T12:00:00Z',
    },
    {}
  );
  assert.equal(withImageAndSticker.text, 'fresh print');
  assert.equal(withImageAndSticker.stickerUrl, '/assets/aistudio/sharkcat_f2075640.png');
  assert.equal(withImageAndSticker.imageUrl, 'https://example.com/comment-photo.jpg');

  const imageOnly = mapBackendCommentToPinComment(
    {
      id: 'c-only-img',
      postId: 'p-1',
      author: 'kaelen',
      body: '',
      image: 'https://example.com/only-photo.jpg',
      time: '2026-12-20T12:05:00Z',
    },
    {}
  );
  assert.equal(imageOnly.text, '');
  assert.equal(imageOnly.stickerUrl, undefined);
  assert.equal(imageOnly.imageUrl, 'https://example.com/only-photo.jpg');
});

test('appendOptimisticDmMessage and reconcileIncomingDmMessage confirm send receipts without duplicates and track unread state', () => {
  const initial = [
    {
      id: 'dm:alex:own',
      participantId: 'alex',
      unreadCount: 1,
      messages: [
        { id: 'm1', senderId: 'alex', text: 'yo', createdAt: '10:00 AM', seenByPeer: false },
      ],
    },
  ];

  const withOptimistic = appendOptimisticDmMessage(initial, {
    room: 'dm:alex:own',
    senderId: 'own',
    tempId: 'opt-1',
    nowIso: '2026-12-21T10:01:00Z',
    message: { text: 'hey alex', msgType: 'text' },
  });
  assert.equal(withOptimistic[0]?.unreadCount, 0);
  assert.equal(withOptimistic[0]?.messages.length, 2);
  assert.equal(withOptimistic[0]?.messages[1]?.deliveryStatus, 'sending');

  const afterEcho = reconcileIncomingDmMessage(
    withOptimistic,
    {
      id: 'srv-2',
      room: 'dm:alex:own',
      author: 'own',
      body: 'hey alex',
      time: '2026-12-21T10:01:02Z',
    },
    { currentUsername: 'own', isActivelyOpen: true }
  );
  assert.equal(afterEcho[0]?.messages.length, 2);
  assert.equal(afterEcho[0]?.messages[1]?.id, 'srv-2');
  assert.equal(afterEcho[0]?.messages[1]?.deliveryStatus, 'sent');
  assert.equal(afterEcho[0]?.messages[1]?.seenByPeer, false);

  // Incoming peer reply while DM is NOT open increments unread AND marks prior outgoing as seen
  const afterBackgroundReply = reconcileIncomingDmMessage(
    afterEcho,
    {
      id: 'srv-3',
      room: 'dm:alex:own',
      author: 'alex',
      body: 'got it!',
      time: '2026-12-21T10:02:00Z',
    },
    { currentUsername: 'own', isActivelyOpen: false }
  );
  assert.equal(afterBackgroundReply[0]?.unreadCount, 1);
  assert.equal(afterBackgroundReply[0]?.messages[1]?.seenByPeer, true);

  // Brand new DM room from someone not yet in threads creates a new thread
  const withNewSender = reconcileIncomingDmMessage(
    afterBackgroundReply,
    {
      id: 'srv-99',
      room: 'dm:nadia:own',
      author: 'nadia',
      body: 'new thread hi',
      time: '2026-12-21T10:05:00Z',
    },
    { currentUsername: 'own', isActivelyOpen: false }
  );
  assert.equal(withNewSender.length, 2);
  assert.equal(withNewSender[0]?.id, 'dm:nadia:own');
  assert.equal(withNewSender[0]?.participantId, 'nadia');
  assert.equal(withNewSender[0]?.unreadCount, 1);
});

test('applyDmReadReceiptEvent distinguishes self read from peer read receipts', () => {
  const threads = [
    {
      id: 'dm:alex:own',
      participantId: 'alex',
      unreadCount: 2,
      messages: [
        {
          id: 'm1',
          senderId: 'own',
          text: 'check this',
          createdAt: '10:00 AM',
          createdAtIso: '2026-12-21T10:00:00Z',
          seenByPeer: false,
        },
        {
          id: 'm2',
          senderId: 'own',
          text: 'later ping',
          createdAt: '10:10 AM',
          createdAtIso: '2026-12-21T10:10:00Z',
          seenByPeer: false,
        },
      ],
    },
  ];

  // Self read clears unreadCount without falsely marking outgoing as seenByPeer
  const afterSelf = applyDmReadReceiptEvent(threads, {
    room: 'dm:alex:own',
    reader: 'Own',
    currentUsername: 'own',
    readAtIso: '2026-12-21T10:05:00Z',
  });
  assert.equal(afterSelf[0]?.unreadCount, 0);
  assert.equal(afterSelf[0]?.messages[0]?.seenByPeer, false);

  // Peer read up to 10:05 marks m1 seen, leaves m2 (10:10) unseen
  const afterPeer = applyDmReadReceiptEvent(afterSelf, {
    room: 'dm:alex:own',
    reader: 'alex',
    currentUsername: 'own',
    readAtIso: '2026-12-21T10:05:00Z',
  });
  assert.equal(afterPeer[0]?.messages[0]?.seenByPeer, true);
  assert.equal(afterPeer[0]?.messages[1]?.seenByPeer, false);
});

test('mergeConversationsReadSnapshot syncs peer cursors, guards recently read open DMs, and infers read from chronological peer replies', () => {
  const inferred = mapBackendConversationToDmThread(
    { room: 'dm:alex:own', with: 'alex' },
    [
      { id: 'm1', room: 'dm:alex:own', author: 'own', body: 'older', time: '2026-12-21T09:00:00Z' },
      { id: 'm2', room: 'dm:alex:own', author: 'alex', body: 'replied', time: '2026-12-21T09:01:00Z' },
      { id: 'm3', room: 'dm:alex:own', author: 'own', body: 'newest unseen', time: '2026-12-21T09:05:00Z' },
    ],
    'own'
  );
  assert.equal(inferred.messages[0]?.seenByPeer, true);
  assert.equal(inferred.messages[2]?.seenByPeer, false);
  assert.equal(inferred.unreadCount, 0);

  const snapshot = mergeConversationsReadSnapshot(
    [inferred],
    [
      {
        room: 'dm:alex:own',
        with: 'alex',
        lastReadBy: { alex: '2026-12-21T09:06:00Z' },
        unreadCount: 1,
      },
      {
        room: 'dm:nadia:own',
        with: 'nadia',
        unreadCount: 1,
        lastMessage: {
          id: 'n1',
          author: 'nadia',
          body: 'hello',
          time: '2026-12-21T09:07:00Z',
        },
      },
    ],
    {
      currentUsername: 'own',
      activeDmRoomId: 'dm:alex:own',
      isViewingActiveDm: true,
    }
  );
  assert.equal(snapshot.changed, true);
  const alexThread = snapshot.nextThreads.find((t) => t.id === 'dm:alex:own');
  const nadiaThread = snapshot.nextThreads.find((t) => t.id === 'dm:nadia:own');
  assert.equal(alexThread?.unreadCount, 0);
  assert.equal(alexThread?.messages[2]?.seenByPeer, true);
  assert.equal(nadiaThread?.unreadCount, 1);
  assert.equal(nadiaThread?.messages[0]?.text, 'hello');
});

test('normalizePresenceStatus handles casing and status variants cleanly', () => {
  assert.equal(normalizePresenceStatus('ONLINE'), 'online');
  assert.equal(normalizePresenceStatus('Active Now'), 'online');
  assert.equal(normalizePresenceStatus(true), 'online');
  assert.equal(normalizePresenceStatus('Away'), 'idle');
  assert.equal(normalizePresenceStatus('idle'), 'idle');
  assert.equal(normalizePresenceStatus('offline'), 'offline');
  assert.equal(normalizePresenceStatus(null), 'offline');
});

test('mergeConversationsReadSnapshot handles image-only lastMessage and prevents duplicate stubs within 10s', () => {
  const existing = [
    {
      id: 'dm:alex:own',
      participantId: 'alex',
      unreadCount: 0,
      messages: [
        {
          id: 'ws-msg-1',
          senderId: 'own',
          text: 'instant ping',
          createdAt: '10:00 AM',
          createdAtIso: '2026-12-21T10:00:00.000Z',
          seenByPeer: false,
          deliveryStatus: 'sent' as const,
        },
      ],
    },
    {
      id: 'dm:mara:own',
      participantId: 'mara',
      unreadCount: 0,
      messages: [],
    },
  ];

  const snapshot = mergeConversationsReadSnapshot(
    existing,
    [
      {
        room: 'dm:alex:own',
        with: 'alex',
        lastMessage: {
          id: 'srv-msg-1',
          author: 'own',
          body: 'instant ping',
          time: '2026-12-21T10:00:02.000Z',
        },
      },
      {
        room: 'dm:mara:own',
        with: 'mara',
        unreadCount: 1,
        lastMessage: {
          id: 'srv-img-1',
          author: 'mara',
          body: '',
          image: 'https://example.com/photo.jpg',
          time: '2026-12-21T10:01:00.000Z',
        },
      },
    ],
    { currentUsername: 'own', isViewingActiveDm: false }
  );

  const alex = snapshot.nextThreads.find((t) => t.id === 'dm:alex:own');
  const mara = snapshot.nextThreads.find((t) => t.id === 'dm:mara:own');
  assert.equal(alex?.messages.length, 1);
  assert.equal(mara?.messages.length, 1);
  assert.equal(mara?.messages[0]?.imageUrl, 'https://example.com/photo.jpg');
  assert.equal(snapshot.nextThreads[0]?.id, 'dm:mara:own');
});

test('mergeDmThreadReadState preserves trailing WS messages sent at or after newest polled message', () => {
  const existing = {
    id: 'dm:alex:own',
    participantId: 'alex',
    unreadCount: 0,
    messages: [
      {
        id: 'm1',
        senderId: 'alex',
        text: 'older',
        createdAt: '10:00 AM',
        createdAtIso: '2026-12-21T10:00:00.000Z',
        seenByPeer: false,
      },
      {
        id: 'm-ws-latest',
        senderId: 'own',
        text: 'fresh ws send',
        createdAt: '10:01 AM',
        createdAtIso: '2026-12-21T10:01:00.500Z',
        seenByPeer: false,
        deliveryStatus: 'sent' as const,
      },
    ],
  };
  const incoming = {
    id: 'dm:alex:own',
    participantId: 'alex',
    unreadCount: 0,
    messages: [
      {
        id: 'm1',
        senderId: 'alex',
        text: 'older',
        createdAt: '10:00 AM',
        createdAtIso: '2026-12-21T10:00:00.000Z',
        seenByPeer: false,
      },
    ],
  };
  const merged = mergeDmThreadReadState(existing, incoming);
  assert.equal(merged.messages.length, 2);
  assert.equal(merged.messages[1]?.id, 'm-ws-latest');
});

test('Scary Elevator DM game round-trips through encode/decode and progression updates', () => {
  const init = createInitialDmGame('elevator', 'Own', 'Alex');
  assert.equal(init.kind, 'elevator');
  assert.equal(init.elevator?.floor, 1);
  assert.equal(init.elevator?.maxFloors, 10);

  const updated = updateElevatorGameState(
    init,
    {
      ...createInitialElevatorState(),
      floor: 4,
      phase: 'playing',
      score: 450,
      bestFloor: 4,
      lastEvent: '@own cleared Floor B3',
      p1: { hp: 85, maxHp: 100, battery: 70, alive: true, floorsCleared: 3 },
      p2: { hp: 100, maxHp: 100, battery: 100, alive: true, floorsCleared: 0 },
    },
    1
  );
  assert.equal(updated.winner, 0);
  assert.equal(updated.elevator?.floor, 4);

  const encoded = encodeDmGame(updated);
  const decoded = extractDmGameFromText(encoded);
  assert.equal(decoded.dmGame?.kind, 'elevator');
  assert.equal(decoded.dmGame?.elevator?.score, 450);
  assert.match(getDmGamePreviewText(updated, 'own'), /The Scary Elevator/);
});

test('tabBadge formats unread title counts and SVG data URL favicons', () => {
  assert.equal(formatTabUnreadCount(0), '');
  assert.equal(formatTabUnreadCount(4), '4');
  assert.equal(formatTabUnreadCount(140), '99+');
  assert.equal(formatTabTitle(0), BASE_DOCUMENT_TITLE);
  assert.equal(formatTabTitle(3), `(3) ${BASE_DOCUMENT_TITLE}`);
  assert.equal(formatTabTitle(120), `(99+) ${BASE_DOCUMENT_TITLE}`);

  const clearFavicon = buildTabFaviconDataUrl(0, '#D9482B');
  const decodedClear = decodeURIComponent(clearFavicon.replace('data:image/svg+xml,', ''));
  assert.ok(clearFavicon.startsWith('data:image/svg+xml,'));
  assert.ok(!decodedClear.includes('#ef4444'));

  const unreadFavicon = buildTabFaviconDataUrl(5, '#D9482B');
  const decodedUnread = decodeURIComponent(unreadFavicon.replace('data:image/svg+xml,', ''));
  assert.ok(decodedUnread.includes('#ef4444'));
  assert.ok(decodedUnread.includes('>5<'));
});

test('resolveReactionEmoticon, toggleMessageReactionList, and DM reaction mapping handle Studio emoticons and emojis', () => {
  const byToken = resolveReactionEmoticon(':sharkcat:');
  assert.equal(byToken.isEmoticon, true);
  assert.equal(byToken.token, ':sharkcat:');
  assert.equal(byToken.url, '/assets/aistudio/sharkcat_f2075640.png');

  const byAlias = resolveReactionEmoticon('817x2');
  assert.equal(byAlias.isEmoticon, true);
  assert.equal(byAlias.token, ':817x2:');
  assert.equal(byAlias.url, '/assets/aistudio/817x2_5f0ed9f0.png');

  const byUrl = resolveReactionEmoticon('/assets/aistudio/sharkcat_f2075640.png');
  assert.equal(byUrl.isEmoticon, true);
  assert.equal(byUrl.token, ':sharkcat:');

  const byEmoji = resolveReactionEmoticon('🔥');
  assert.equal(byEmoji.isEmoticon, false);
  assert.equal(byEmoji.token, '🔥');

  let list = toggleMessageReactionList([], ':sharkcat:');
  assert.deepEqual(list, [{ emoji: ':sharkcat:', count: 1, reacted: true }]);
  list = toggleMessageReactionList(list, '🔥');
  assert.equal(list.length, 2);
  list = toggleMessageReactionList(list, ':sharkcat:');
  assert.deepEqual(list, [{ emoji: '🔥', count: 1, reacted: true }]);

  const dm = mapBackendConversationToDmThread(
    { room: 'dm:alex:own', with: 'alex' },
    [
      {
        id: 'm-react',
        room: 'dm:alex:own',
        author: 'alex',
        body: 'ship it',
        reactions: { ':sharkcat:': ['own', 'alex'], '🔥': ['alex'] },
        time: '2026-12-22T12:00:00Z',
      },
    ],
    'own'
  );
  assert.deepEqual(dm.messages[0]?.reactions, [
    { emoji: ':sharkcat:', count: 2, reacted: true },
    { emoji: '🔥', count: 1, reacted: false },
  ]);
});

test('failed DM messages are preserved across polls, can be retried/reconciled, or removed', () => {
  const initial = [
    {
      id: 'dm:alex:own',
      participantId: 'alex',
      unreadCount: 0,
      messages: [
        {
          id: 'm1',
          senderId: 'alex',
          text: 'hey',
          createdAt: '10:00 AM',
          createdAtIso: '2026-12-22T10:00:00Z',
          seenByPeer: false,
          deliveryStatus: 'sent' as const,
        },
      ],
    },
  ];

  const optimistic = appendOptimisticDmMessage(initial, {
    room: 'dm:alex:own',
    senderId: 'own',
    tempId: 'opt-fail-1',
    nowIso: '2026-12-22T10:01:00Z',
    message: { text: 'offline test', msgType: 'text' },
  });
  const failed = markOptimisticDmMessageFailed(
    optimistic,
    'dm:alex:own',
    'opt-fail-1',
    'Offline'
  );
  assert.equal(failed[0]?.messages[1]?.deliveryStatus, 'failed');
  assert.equal(failed[0]?.messages[1]?.errorText, 'Offline');

  // Polling incoming thread preserves the failed outgoing message and existing reactions
  const mergedDuringPoll = mergeDmThreadReadState(failed[0], {
    id: 'dm:alex:own',
    participantId: 'alex',
    unreadCount: 0,
    messages: [
      {
        id: 'm1',
        senderId: 'alex',
        text: 'hey',
        createdAt: '10:00 AM',
        createdAtIso: '2026-12-22T10:00:00Z',
        seenByPeer: false,
        deliveryStatus: 'sent',
      },
    ],
  });
  assert.equal(mergedDuringPoll.messages.length, 2);
  assert.equal(mergedDuringPoll.messages[1]?.id, 'opt-fail-1');
  assert.equal(mergedDuringPoll.messages[1]?.deliveryStatus, 'failed');

  const retrying = retryOptimisticDmMessage(failed, 'dm:alex:own', 'opt-fail-1');
  assert.equal(retrying[0]?.messages[1]?.deliveryStatus, 'sending');
  assert.equal(retrying[0]?.messages[1]?.errorText, undefined);

  const confirmed = reconcileIncomingDmMessage(
    retrying,
    {
      id: 'srv-retry-1',
      room: 'dm:alex:own',
      author: 'own',
      body: 'offline test',
      time: '2026-12-22T10:02:00Z',
    },
    { currentUsername: 'own', isActivelyOpen: true, tempId: 'opt-fail-1' }
  );
  assert.equal(confirmed[0]?.messages.length, 2);
  assert.equal(confirmed[0]?.messages[1]?.id, 'srv-retry-1');
  assert.equal(confirmed[0]?.messages[1]?.deliveryStatus, 'sent');

  const removed = removeDmMessage(failed, 'dm:alex:own', 'opt-fail-1');
  assert.equal(removed[0]?.messages.length, 1);
});

test('isDirectMessageBackendNotification filters DM notifications and mapBackendNotification preserves routing targets', () => {
  assert.equal(isDirectMessageBackendNotification({ type: 'message', actor: 'alex' }), true);
  assert.equal(isDirectMessageBackendNotification({ type: 'dm', actor: 'alex' }), true);
  assert.equal(isDirectMessageBackendNotification({ type: 'direct_message', actor: 'alex' }), true);
  assert.equal(isDirectMessageBackendNotification({ type: 'mention', room: 'dm:alex:own' }), true);
  assert.equal(isDirectMessageBackendNotification({ type: 'like', postId: 'p1' }), false);
  assert.equal(isDirectMessageBackendNotification({ type: 'comment', postId: 'p1' }), false);
  assert.equal(isDirectMessageBackendNotification({ type: 'follow', actor: 'alex' }), false);
  assert.equal(isDirectMessageBackendNotification({ type: 'mention', room: 'global' }), false);

  const mention = mapBackendNotification({
    id: 'n-mention',
    type: 'chat_mention',
    actor: 'alex',
    room: 'design-crit',
    messageId: 'msg-9',
    body: 'check this layout',
  });
  assert.equal(mention.type, 'mention');
  assert.equal(mention.targetRoom, 'design-crit');
  assert.equal(mention.targetMessageId, 'msg-9');

  const watch = mapBackendNotification({
    id: 'n-watch',
    type: 'watch_party',
    actor: 'kaelen',
    partyCode: 'ROOM42',
    body: 'invited you to Watch Together',
  });
  assert.equal(watch.type, 'watch');
  assert.equal(watch.targetPartyCode, 'ROOM42');

  const badge = mapBackendNotification({ id: 'n-badge', type: 'badge', actor: 'progress' });
  assert.equal(badge.type, 'badge');

  const streak = mapBackendNotification({ id: 'n-streak', type: 'streak', actor: 'maya' });
  assert.equal(streak.type, 'streak');
});

test('DEFAULT_FAVICON_URL uses the two-cats companion logo asset', () => {
  assert.equal(DEFAULT_FAVICON_URL, '/assets/aistudio/two_0d96fa32.png');
});



