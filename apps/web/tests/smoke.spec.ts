import { expect, test } from '@playwright/test';

const mockTrack = {
  id: '00000000-0000-0000-0000-000000000001',
  title: 'Open Horizon',
  artistId: '00000000-0000-0000-0000-000000000010',
  artistName: 'CC Collective',
  albumId: null,
  albumTitle: null,
  coverUrl: null,
  durationSec: 180,
  genre: 'ambient',
  streamUrl: 'https://example.com/open-horizon.mp3',
  bitrate: 192,
  licenseType: 'CC BY',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  source: 'JAMENDO',
  externalId: 'jam-999',
  downloadAllowed: true,
};

test('guest can search/play, and user can register, login, and create a playlist', async ({ page }) => {
  const playlists: Array<{
    id: string;
    name: string;
    description: string | null;
    isPublic: boolean;
    trackCount: number;
    updatedAt: string;
  }> = [];

  await page.route('**/api/v1/home*', async (route) => {
    await route.fulfill({
      json: {
        featuredTracks: { items: [mockTrack], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false },
        newReleases: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
        genres: ['ambient'],
      },
    });
  });

  await page.route('**/api/v1/search*', async (route) => {
    await route.fulfill({
      json: {
        query: 'Horizon',
        tracks: { items: [mockTrack], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false },
        artists: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
        albums: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
      },
    });
  });

  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({ status: 401, json: { status: 401, message: 'No session' } });
  });

  await page.route('**/api/v1/auth/register', async (route) => {
    await route.fulfill({
      status: 201,
      json: {
        accessToken: 'mock-jwt-token',
        expiresInSeconds: 900,
        refreshToken: null,
        user: { id: 'u-1', email: 'test@example.com', displayName: 'Test Listener', role: 'LISTENER' },
      },
    });
  });

  await page.route('**/api/v1/auth/login', async (route) => {
    await route.fulfill({
      status: 200,
      json: {
        accessToken: 'mock-jwt-token',
        expiresInSeconds: 900,
        refreshToken: null,
        user: { id: 'u-1', email: 'test@example.com', displayName: 'Test Listener', role: 'LISTENER' },
      },
    });
  });

  await page.route('**/api/v1/auth/logout', async (route) => {
    await route.fulfill({ status: 204 });
  });

  await page.route('**/api/v1/me/player-state', async (route) => {
    await route.fulfill({
      json: { queue: [], currentIndex: -1, positionSec: 0, version: 0, updatedAt: new Date().toISOString() },
    });
  });

  await page.route('**/api/v1/me/library*', async (route) => {
    await route.fulfill({
      json: {
        likedTracks: { items: [], page: 0, size: 50, totalElements: 0, totalPages: 0, hasNext: false },
        playlists: { items: playlists, page: 0, size: 50, totalElements: playlists.length, totalPages: 1, hasNext: false },
        followedArtists: { items: [], page: 0, size: 50, totalElements: 0, totalPages: 0, hasNext: false },
      },
    });
  });

  await page.route('**/api/v1/me/history*', async (route) => {
    await route.fulfill({
      json: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
    });
  });

  await page.route('**/api/v1/playlists*', async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { name: string };
      const created = {
        id: 'pl-1',
        name: body.name,
        description: null,
        isPublic: false,
        trackCount: 0,
        updatedAt: new Date().toISOString(),
      };
      playlists.push(created);
      await route.fulfill({ status: 201, json: created });
      return;
    }
    await route.fulfill({
      json: { items: playlists, page: 0, size: 20, totalElements: playlists.length, totalPages: 1, hasNext: false },
    });
  });

  // 1. Guest flow
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Listen Free, No Ads' })).toBeVisible();
  await page.getByRole('link', { name: 'Search' }).click();
  await page.getByPlaceholder('Search songs, artists, or albums...').fill('Horizon');
  await expect(page.getByText('Open Horizon')).toBeVisible();
  await page.getByRole('button', { name: 'Play Open Horizon' }).click();
  await expect(page.getByRole('region', { name: 'Mini player' })).toBeVisible();

  // 2. Register -> Library -> Logout -> Login -> Create Playlist
  await page.getByRole('link', { name: /Log in \/ Register/i }).click();
  await page.getByRole('link', { name: 'Create one' }).click();
  await page.getByLabel('Display Name').fill('Test Listener');
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('Password123');
  await page.getByRole('button', { name: 'Create account' }).click();

  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();

  await page.getByRole('button', { name: 'Log out' }).click();
  await page.getByRole('link', { name: /Log in \/ Register/i }).click();
  await page.getByLabel('Email').fill('test@example.com');
  await page.getByLabel('Password').fill('Password123');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible();
  await page.getByLabel('New playlist name').fill('Road Trip');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.getByText('Road Trip')).toBeVisible();
});
