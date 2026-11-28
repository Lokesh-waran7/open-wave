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

test('guest user can open app, search, and play a track without login', async ({ page }) => {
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

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Listen Free, No Ads' })).toBeVisible();

  await page.getByRole('link', { name: 'Search' }).click();
  await page.getByPlaceholder('Search songs, artists, or albums...').fill('Horizon');

  await expect(page.getByText('Open Horizon')).toBeVisible();
  await expect(page.getByRole('link', { name: /CC BY/i })).toHaveAttribute(
    'href',
    'https://creativecommons.org/licenses/by/4.0/',
  );

  await page.getByRole('button', { name: 'Play Open Horizon' }).click();
  await expect(page.getByRole('region', { name: 'Mini player' })).toBeVisible();
});
