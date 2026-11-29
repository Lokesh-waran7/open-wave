import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

const mockTrack = {
  id: '00000000-0000-0000-0000-000000000001',
  title: 'Shared Tamil Melody',
  artistId: '00000000-0000-0000-0000-000000000010',
  artistName: 'Carnatic Ensemble',
  albumId: null,
  albumTitle: null,
  coverUrl: null,
  durationSec: 210,
  genre: 'Tamil',
  language: 'tamil',
  streamUrl: 'https://example.com/shared-tamil.mp3',
  bitrate: 192,
  licenseType: 'CC BY',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  source: 'JAMENDO',
  externalId: 'jam-101',
  downloadAllowed: true,
};

interface BrokerJamState {
  code: string;
  hostId: string;
  controlMode: 'HOST_ONLY' | 'EVERYONE' | 'SUGGEST';
  status: 'PLAYING' | 'PAUSED' | 'STOPPED';
  currentTrack: typeof mockTrack | null;
  positionMs: number;
  serverTimeMs: number;
  queue: Array<typeof mockTrack>;
  suggestions: Array<unknown>;
  participants: Array<{
    participantId: string;
    displayName: string;
    isHost: boolean;
    connected: boolean;
  }>;
  version: number;
  expiresAt: string;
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
    // Fall back to raw STOMP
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
    if (colon > 0) {
      headers[line.slice(0, colon)] = line.slice(colon + 1);
    }
  }
  return { command, headers, body };
}

test('two browser contexts in a Jam share track playback when A taps a track on Home', async ({ browser }) => {
  const jamCode = 'SYNC42';
  const jamState: BrokerJamState = {
    code: jamCode,
    hostId: 'p-host',
    controlMode: 'EVERYONE',
    status: 'PAUSED',
    currentTrack: null,
    positionMs: 0,
    serverTimeMs: Date.now(),
    queue: [],
    suggestions: [],
    participants: [
      { participantId: 'p-host', displayName: 'Host Alice', isHost: true, connected: true },
      { participantId: 'p-guest', displayName: 'Guest Bob', isHost: false, connected: true },
    ],
    version: 1,
    expiresAt: new Date(Date.now() + 7200_000).toISOString(),
  };

  const clients: Array<{ ws: WebSocketRoute; topicSubId: string | null }> = [];

  const broadcastEvent = (type: string) => {
    const payload = JSON.stringify({ type, state: jamState });
    for (const c of clients) {
      if (c.topicSubId) {
        c.ws.send(
          sockjsWrap(
            formatStompFrame(
              'MESSAGE',
              {
                destination: `/topic/jam/${jamCode}`,
                subscription: c.topicSubId,
                'message-id': `msg-${jamState.version}`,
                'content-type': 'application/json',
              },
              payload,
            ),
          ),
        );
      }
    }
  };

  const setupPage = async (page: Page, participantId: string, displayName: string, isHost: boolean) => {
    await page.route('**/api/v1/auth/refresh', async (route) => {
      await route.fulfill({ status: 401, json: { status: 401, message: 'No session' } });
    });
    await page.route('**/api/v1/home*', async (route) => {
      await route.fulfill({
        json: {
          featuredTracks: { items: [mockTrack], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false },
          newReleases: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
          tamilTracks: { items: [mockTrack], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false },
          genres: ['Tamil'],
        },
      });
    });
    await page.route('**/api/v1/me/player-state', async (route) => {
      await route.fulfill({
        json: { queue: [], currentIndex: -1, positionSec: 0, version: 0, updatedAt: new Date().toISOString() },
      });
    });
    await page.route(`**/api/v1/jams/${jamCode}`, async (route) => {
      await route.fulfill({
        json: {
          code: jamCode,
          hostDisplayName: 'Host Alice',
          participantCount: jamState.participants.length,
          controlMode: jamState.controlMode,
          currentTrackTitle: jamState.currentTrack?.title ?? null,
          currentTrackArtist: jamState.currentTrack?.artistName ?? null,
        },
      });
    });
    await page.route('**/api/v1/jams', async (route) => {
      await route.fulfill({
        status: 201,
        json: {
          code: jamCode,
          state: jamState,
          participantId,
          displayName,
          guestToken: isHost ? 'tok-host' : 'tok-guest',
        },
      });
    });
    await page.route(`**/api/v1/jams/${jamCode}/join`, async (route) => {
      await route.fulfill({
        json: {
          code: jamCode,
          state: jamState,
          participantId,
          displayName,
          guestToken: isHost ? 'tok-host' : 'tok-guest',
        },
      });
    });
    await page.route('**/ws/info*', async (route) => {
      await route.fulfill({
        json: { websocket: true, origins: ['*:*'], cookie_needed: false, entropy: 12345 },
      });
    });

    await page.routeWebSocket('**/ws/**', (ws) => {
      const client = { ws, topicSubId: null as string | null };
      clients.push(client);
      ws.send('o');

      ws.onMessage((message) => {
        const text = typeof message === 'string' ? message : message.toString();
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
                    {
                      destination: dest,
                      subscription: client.topicSubId,
                      'message-id': `init-${jamState.version}`,
                      'content-type': 'application/json',
                    },
                    JSON.stringify({ type: 'jam.state', state: jamState }),
                  ),
                ),
              );
            }
          } else if (frame.command === 'SEND') {
            const dest = frame.headers['destination'] ?? '';
            const body = frame.body ? JSON.parse(frame.body) : {};
            if (dest === `/app/jam.${jamCode}.setTrack`) {
              jamState.currentTrack = mockTrack;
              jamState.status = 'PLAYING';
              jamState.positionMs = 0;
              jamState.serverTimeMs = Date.now();
              jamState.version += 1;
              broadcastEvent('jam.track');
            } else if (dest === `/app/jam.${jamCode}.queue.add`) {
              jamState.queue.push(mockTrack);
              jamState.version += 1;
              broadcastEvent('jam.queue');
            } else if (dest === `/app/jam.${jamCode}.ping`) {
              ws.send(
                sockjsWrap(
                  formatStompFrame(
                    'MESSAGE',
                    {
                      destination: '/user/queue/pong',
                      subscription: 'sub-pong',
                      'content-type': 'application/json',
                    },
                    JSON.stringify({
                      pingId: body.pingId,
                      clientSendMs: body.clientSendMs,
                      serverTimeMs: Date.now(),
                    }),
                  ),
                ),
              );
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

  await setupPage(pageA, 'p-host', 'Host Alice', true);
  await setupPage(pageB, 'p-guest', 'Guest Bob', false);

  // A creates Jam
  await pageA.goto('/jam');
  await pageA.locator('#jam-host-name').fill('Host Alice');
  await pageA.getByRole('button', { name: /Start Jam/i }).click();
  await expect(pageA.getByRole('heading', { name: jamCode })).toBeVisible();

  // B joins Jam via /jam/SYNC42
  await pageB.goto(`/jam/${jamCode}`);
  await pageB.locator('#join-guest-name').fill('Guest Bob');
  await pageB.getByRole('button', { name: /Join and listen/i }).click();
  await expect(pageB.getByRole('heading', { name: jamCode })).toBeVisible();

  // A navigates to Home and taps the track
  await pageA.getByRole('link', { name: 'Home' }).first().click();
  await expect(pageA.getByText('Shared Tamil Melody').first()).toBeVisible();
  await pageA.getByText('Shared Tamil Melody').first().click();

  // B's Jam page & player must show Shared Tamil Melody within a few seconds
  await expect(pageB.getByText('Shared Tamil Melody').first()).toBeVisible({ timeout: 5000 });
  await pageA.getByRole('link', { name: 'Jam' }).first().click();
  await expect(pageA.getByText('Shared Tamil Melody').first()).toBeVisible({ timeout: 5000 });

  await contextA.close();
  await contextB.close();
});
