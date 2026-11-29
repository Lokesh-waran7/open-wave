import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

const makeTrack = (n: number) => ({
  id: `00000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`,
  title: `Track ${n}`,
  artistId: '00000000-0000-0000-0000-000000000010',
  artistName: `Artist ${n}`,
  albumId: null,
  albumTitle: null,
  coverUrl: null,
  durationSec: 180 + n,
  genre: 'Tamil',
  language: 'tamil',
  streamUrl: `https://example.com/track-${n}.mp3`,
  bitrate: 192,
  licenseType: 'CC BY',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  source: 'JAMENDO',
  externalId: `jam-${n}`,
  downloadAllowed: true,
});

interface BrokerQueueItem {
  queueItemId: string;
  track: ReturnType<typeof makeTrack>;
  addedByParticipantId: string;
  addedByName: string;
  addedAt: string;
}

interface BrokerJamState {
  jamId: string;
  code: string;
  version: number;
  trackId: string | null;
  currentTrack: ReturnType<typeof makeTrack> | null;
  queue: BrokerQueueItem[];
  status: 'PLAYING' | 'PAUSED';
  positionMs: number;
  serverTimeMs: number;
  hostId: string;
  controlMode: 'HOST_ONLY' | 'EVERYONE' | 'SUGGEST';
  participants: Array<{
    participantId: string;
    displayName: string;
    isHost: boolean;
    isGuest: boolean;
    joinedAt: string;
  }>;
  suggestions: Array<unknown>;
}

function formatStompFrame(command: string, headers: Record<string, string>, body = ''): string {
  const headerLines = Object.entries(headers).map(([k, v]) => `${k}:${v}`);
  return `${command}\n${headerLines.join('\n')}\n\n${body}\0`;
}

function sockjsWrap(frame: string): string {
  return `a${JSON.stringify([frame])}`;
}

function parseSockjsClientFrames(raw: string): string[] {
  if (!raw || raw === '[]') return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    // raw
  }
  return [raw];
}

function parseStompFrame(raw: string): { command: string; headers: Record<string, string>; body: string } | null {
  const cleaned = raw.replace(/\0+$/, '');
  if (!cleaned.trim()) return null;
  const idx = cleaned.indexOf('\n\n');
  const head = idx >= 0 ? cleaned.slice(0, idx) : cleaned;
  const body = idx >= 0 ? cleaned.slice(idx + 2) : '';
  const lines = head.split('\n');
  const command = (lines[0] ?? '').trim();
  const headers: Record<string, string> = {};
  for (const line of lines.slice(1)) {
    const colon = line.indexOf(':');
    if (colon > 0) headers[line.slice(0, colon)] = line.slice(colon + 1);
  }
  return { command, headers, body };
}

test('two contexts share queue add, remove (by queueItemId), reorder, and concurrent stale-version edits', async ({ browser }) => {
  const jamCode = 'QUE999';
  const t1 = makeTrack(1);
  const t2 = makeTrack(2);
  const t3 = makeTrack(3);
  const t4 = makeTrack(4);
  const trackCatalog = new Map([t1, t2, t3, t4].map((t) => [t.id, t]));
  let qSeq = 3;

  const jamState: BrokerJamState = {
    jamId: 'jam-uuid-1',
    code: jamCode,
    version: 1,
    trackId: t1.id,
    currentTrack: t1,
    queue: [
      { queueItemId: 'qi-1', track: t1, addedByParticipantId: 'p-host', addedByName: 'Host Alice', addedAt: new Date().toISOString() },
      { queueItemId: 'qi-2', track: t2, addedByParticipantId: 'p-host', addedByName: 'Host Alice', addedAt: new Date().toISOString() },
      { queueItemId: 'qi-3', track: t3, addedByParticipantId: 'p-guest', addedByName: 'Guest Bob', addedAt: new Date().toISOString() },
    ],
    status: 'PAUSED',
    positionMs: 0,
    serverTimeMs: Date.now(),
    hostId: 'p-host',
    controlMode: 'EVERYONE',
    participants: [
      { participantId: 'p-host', displayName: 'Host Alice', isHost: true, isGuest: true, joinedAt: new Date().toISOString() },
      { participantId: 'p-guest', displayName: 'Guest Bob', isHost: false, isGuest: true, joinedAt: new Date().toISOString() },
    ],
    suggestions: [],
  };

  const clients: Array<{ ws: WebSocketRoute; topicSubId: string | null; participantId: string; displayName: string }> = [];

  const broadcastEvent = (type: string, message: string | null = null) => {
    const payload = JSON.stringify({ type, state: jamState, participants: jamState.participants, message });
    for (const c of clients) {
      if (c.topicSubId) {
        c.ws.send(
          sockjsWrap(
            formatStompFrame(
              'MESSAGE',
              {
                destination: `/topic/jam/${jamCode}`,
                subscription: c.topicSubId,
                'message-id': `msg-${jamState.version}-${Math.random()}`,
                'content-type': 'application/json',
              },
              payload,
            ),
          ),
        );
      }
    }
  };

  const setupPage = async (page: Page, participantId: string, displayName: string) => {
    await page.route('**/api/v1/auth/refresh', (r) => r.fulfill({ status: 401, json: { status: 401, message: 'No session' } }));
    await page.route('**/api/v1/me/player-state', (r) => r.fulfill({ json: { queue: [], currentIndex: -1, positionSec: 0, version: 0, updatedAt: new Date().toISOString() } }));
    await page.route('**/api/v1/home*', (r) =>
      r.fulfill({
        json: {
          featuredTracks: { items: [t1, t2, t3, t4], page: 0, size: 20, totalElements: 4, totalPages: 1, hasNext: false },
          newReleases: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
          tamilTracks: { items: [t4], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false },
          genres: ['Tamil'],
        },
      }),
    );
    await page.route(`**/api/v1/jams/${jamCode}`, (r) =>
      r.fulfill({
        json: {
          code: jamCode,
          status: 'ACTIVE',
          hostDisplayName: 'Host Alice',
          participantCount: jamState.participants.length,
          currentTrackTitle: jamState.currentTrack?.title ?? null,
          currentTrackArtist: jamState.currentTrack?.artistName ?? null,
        },
      }),
    );
    await page.route('**/api/v1/jams', (r) =>
      r.fulfill({
        status: 201,
        json: { code: jamCode, sharePath: `/jam/${jamCode}`, participantId, displayName, guestToken: 'tok-host', state: jamState },
      }),
    );
    await page.route(`**/api/v1/jams/${jamCode}/join`, (r) =>
      r.fulfill({
        json: { code: jamCode, sharePath: `/jam/${jamCode}`, participantId, displayName, guestToken: 'tok-guest', state: jamState },
      }),
    );
    await page.route('**/ws/info*', (r) => r.fulfill({ json: { websocket: true, origins: ['*:*'], cookie_needed: false, entropy: 123 } }));

    await page.routeWebSocket('**/ws/**', (ws) => {
      const client = { ws, topicSubId: null as string | null, participantId, displayName };
      clients.push(client);
      ws.send('o');

      ws.onMessage((msg) => {
        const text = typeof msg === 'string' ? msg : msg.toString();
        for (const rawFrame of parseSockjsClientFrames(text)) {
          const frame = parseStompFrame(rawFrame);
          if (!frame) continue;
          if (frame.command === 'CONNECT' || frame.command === 'STOMP') {
            ws.send(sockjsWrap(formatStompFrame('CONNECTED', { version: '1.2', 'heart-beat': '0,0' })));
          } else if (frame.command === 'SUBSCRIBE') {
            const dest = frame.headers['destination'] ?? '';
            if (dest === `/topic/jam/${jamCode}`) {
              client.topicSubId = frame.headers['id'] ?? 'sub-0';
              ws.send(
                sockjsWrap(
                  formatStompFrame(
                    'MESSAGE',
                    { destination: dest, subscription: client.topicSubId, 'message-id': `init-${jamState.version}`, 'content-type': 'application/json' },
                    JSON.stringify({ type: 'jam.state', state: jamState, participants: jamState.participants, message: null }),
                  ),
                ),
              );
            }
          } else if (frame.command === 'SEND') {
            const dest = frame.headers['destination'] ?? '';
            const body = frame.body ? JSON.parse(frame.body) : {};
            const baseVersion = typeof body.baseVersion === 'number' ? body.baseVersion : -1;

            if (dest.endsWith('.ping')) {
              ws.send(
                sockjsWrap(
                  formatStompFrame(
                    'MESSAGE',
                    { destination: '/user/queue/pong', subscription: 'sub-pong', 'content-type': 'application/json' },
                    JSON.stringify({ pingId: body.pingId, clientSendMs: body.clientSendMs, serverTimeMs: Date.now() }),
                  ),
                ),
              );
              continue;
            }
            if (dest.endsWith('.join')) {
              broadcastEvent('jam.join');
              continue;
            }

            if (baseVersion < jamState.version) {
              // Stale version: return latest state without applying
              broadcastEvent('jam.state', 'Queue changed');
              continue;
            }

            if (dest.endsWith('.queue.add')) {
              const track = trackCatalog.get(body.trackId);
              if (track) {
                jamState.queue.push({
                  queueItemId: `qi-${++qSeq}`,
                  track,
                  addedByParticipantId: client.participantId,
                  addedByName: client.displayName,
                  addedAt: new Date().toISOString(),
                });
                jamState.version += 1;
                broadcastEvent('jam.queue.add');
              }
            } else if (dest.endsWith('.queue.remove')) {
              const qItemId = body.queueItemId;
              const idx = jamState.queue.findIndex((q) => q.queueItemId === qItemId);
              if (idx >= 0) {
                const [removed] = jamState.queue.splice(idx, 1);
                if (removed && jamState.currentTrack?.id === removed.track.id) {
                  const nextItem = jamState.queue[Math.min(idx, jamState.queue.length - 1)] ?? null;
                  jamState.currentTrack = nextItem?.track ?? null;
                  jamState.trackId = nextItem?.track.id ?? null;
                }
                jamState.version += 1;
                broadcastEvent('jam.queue.remove');
              }
            } else if (dest.endsWith('.queue.reorder')) {
              const order: string[] = Array.isArray(body.orderedQueueItemIds) ? body.orderedQueueItemIds : [];
              const byId = new Map(jamState.queue.map((q) => [q.queueItemId, q]));
              const reordered = order.map((id) => byId.get(id)).filter((x): x is BrokerQueueItem => Boolean(x));
              if (reordered.length === jamState.queue.length) {
                jamState.queue = reordered;
                jamState.version += 1;
                broadcastEvent('jam.queue.reorder');
              }
            }
          }
        }
      });
    });
  };

  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  await setupPage(pageA, 'p-host', 'Host Alice');
  await setupPage(pageB, 'p-guest', 'Guest Bob');

  await pageA.goto('/jam');
  await pageA.locator('#jam-host-name').fill('Host Alice');
  await pageA.getByRole('button', { name: /Start Jam/i }).click();
  await expect(pageA.getByRole('heading', { name: jamCode })).toBeVisible();

  await pageB.goto(`/jam/${jamCode}`);
  await pageB.locator('#join-guest-name').fill('Guest Bob');
  await pageB.getByRole('button', { name: /Join and listen/i }).click();
  await expect(pageB.getByRole('heading', { name: jamCode })).toBeVisible();

  // 1. A removes Track 2 -> both A and B lose Track 2 and show same version
  await pageA.getByRole('button', { name: 'Remove Track 2 from Jam queue' }).click();
  await expect(pageA.getByText('Track 2')).toHaveCount(0);
  await expect(pageB.getByText('Track 2')).toHaveCount(0);
  await expect(pageA.getByTestId('jam-queue-version')).toHaveText('v2');
  await expect(pageB.getByTestId('jam-queue-version')).toHaveText('v2');

  // 2. A navigates to Home, adds Track 4 -> both A and B show Track 4
  await pageA.getByRole('link', { name: 'Home' }).first().click();
  await pageA.getByRole('button', { name: 'Add to Jam queue: Track 4' }).first().click();
  await pageA.getByRole('link', { name: 'Jam' }).first().click();
  await expect(pageA.getByText('Track 4')).toBeVisible();
  await expect(pageB.getByText('Track 4')).toBeVisible();

  // 3. A reorders Track 3 up -> both A and B reflect new order
  await pageA.getByRole('button', { name: 'Reorder options for Track 3' }).click();
  await pageA.getByRole('button', { name: 'Move Track 3 up' }).click();
  const firstQueueTitleA = await pageA.getByTestId('jam-queue-item').first().textContent();
  const firstQueueTitleB = await pageB.getByTestId('jam-queue-item').first().textContent();
  expect(firstQueueTitleA).toContain('Track 3');
  expect(firstQueueTitleB).toContain('Track 3');

  // 4. Concurrent edit: simulate B adding a track directly on server (version bumps) while A removes Track 3 with stale version
  jamState.queue.push({
    queueItemId: 'qi-concurrent',
    track: t2,
    addedByParticipantId: 'p-guest',
    addedByName: 'Guest Bob',
    addedAt: new Date().toISOString(),
  });
  jamState.version += 1;
  // A hasn't received the broadcast yet, clicks Remove Track 3 -> A sends stale baseVersion, server returns latest state, A re-applies removal!
  await pageA.getByRole('button', { name: 'Remove Track 3 from Jam queue' }).click();
  await expect(pageA.getByText('Track 3')).toHaveCount(0);
  await expect(pageB.getByText('Track 3')).toHaveCount(0);
  await expect(pageA.getByText('Track 2')).toBeVisible();
  await expect(pageB.getByText('Track 2')).toBeVisible();

  await contextA.close();
  await contextB.close();
});

for (const width of [360, 390, 430] as const) {
  test(`Jam page at ${width}px with 20-item queue and long title has no overflow and tappable controls`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const longTrack = {
      ...makeTrack(1),
      title: 'Tiruvalluvar Sacred Kural Chapter One Praise of God Extended Symphony Version',
      artistName: 'Thiruvalluvar Classical Ensemble Chennai',
      licenseType: 'CC BY-NC-ND',
      licenseUrl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    };
    const queue = Array.from({ length: 20 }, (_, i) => ({
      queueItemId: `qi-${i + 1}`,
      track: i === 0 ? longTrack : makeTrack(i + 1),
      addedByParticipantId: 'p-host',
      addedByName: 'Host Alice',
      addedAt: new Date().toISOString(),
    }));
    const jamState = {
      jamId: 'jam-mob-1',
      code: 'MOB390',
      version: 11,
      trackId: longTrack.id,
      currentTrack: longTrack,
      queue,
      status: 'PLAYING' as const,
      positionMs: 12000,
      serverTimeMs: Date.now(),
      hostId: 'p-host',
      controlMode: 'EVERYONE' as const,
      participants: [
        { participantId: 'p-host', displayName: 'Host Alice', isHost: true, isGuest: true, joinedAt: new Date().toISOString() },
        { participantId: 'p-guest', displayName: 'Guest Bob', isHost: false, isGuest: true, joinedAt: new Date().toISOString() },
      ],
      suggestions: [],
    };

    await page.route('**/api/v1/auth/refresh', (r) => r.fulfill({ status: 401, json: { status: 401, message: 'No session' } }));
    await page.route('**/api/v1/me/player-state', (r) => r.fulfill({ json: { queue: [], currentIndex: -1, positionSec: 0, version: 0, updatedAt: new Date().toISOString() } }));
    await page.route('**/api/v1/jams', (r) =>
      r.fulfill({
        status: 201,
        json: { code: 'MOB390', sharePath: '/jam/MOB390', participantId: 'p-host', displayName: 'Host Alice', guestToken: 'tok-host', state: jamState },
      }),
    );
    await page.route('**/ws/info*', (r) => r.fulfill({ json: { websocket: true, origins: ['*:*'], cookie_needed: false, entropy: 123 } }));
    await page.routeWebSocket('**/ws/**', (ws) => {
      ws.send('o');
      ws.onMessage((msg) => {
        const text = typeof msg === 'string' ? msg : msg.toString();
        for (const rawFrame of parseSockjsClientFrames(text)) {
          const frame = parseStompFrame(rawFrame);
          if (!frame) continue;
          if (frame.command === 'CONNECT' || frame.command === 'STOMP') {
            ws.send(sockjsWrap(formatStompFrame('CONNECTED', { version: '1.2', 'heart-beat': '0,0' })));
          } else if (frame.command === 'SUBSCRIBE' && frame.headers['destination'] === '/topic/jam/MOB390') {
            ws.send(
              sockjsWrap(
                formatStompFrame(
                  'MESSAGE',
                  { destination: '/topic/jam/MOB390', subscription: frame.headers['id'] ?? 'sub-0', 'message-id': 'init-11', 'content-type': 'application/json' },
                  JSON.stringify({ type: 'jam.state', state: jamState, participants: jamState.participants, message: null }),
                ),
              ),
            );
          }
        }
      });
    });

    await page.goto('/jam');
    await page.locator('#jam-host-name').fill('Host Alice');
    await page.getByRole('button', { name: /Start Jam/i }).click();
    await expect(page.getByRole('heading', { name: 'MOB390' })).toBeVisible();
    await expect(page.getByText('Shared Queue (20)')).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);

    const removeBtn = page.getByRole('button', { name: `Remove ${longTrack.title} from Jam queue` });
    const reorderBtn = page.getByRole('button', { name: `Reorder options for ${longTrack.title}` });
    await expect(removeBtn).toBeVisible();
    await expect(reorderBtn).toBeVisible();

    const removeBox = await removeBtn.boundingBox();
    const reorderBox = await reorderBtn.boundingBox();
    expect(removeBox).not.toBeNull();
    expect(reorderBox).not.toBeNull();
    expect(removeBox!.height).toBeGreaterThanOrEqual(44);
    expect(reorderBox!.height).toBeGreaterThanOrEqual(44);

    if (width === 390) {
      await page.screenshot({ path: 'test-results/mobile/mobile-jam-queue-390.png' });
    }
  });
}
