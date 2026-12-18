import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafeRichPostHtml,
  encodeStickerMessage,
  extractStickerFromText,
  formatClockTime,
  formatInstagramLastActive,
  getActiveMentionQuery,
  htmlToReadableText,
  makeDmRoomId,
  mapBackendConversationToDmThread,
  mapBackendMessageToChannelMessage,
  mapBackendPostToPin,
  mergeDmThreadReadState,
  normalizeBackendCategory,
  normalizeRobloxPresence,
  parseBackendPostContent,
  parseRichMessageSegments,
  stickerUrlToToken,
  textToSafeHtml,
} from './backendAdapter';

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




