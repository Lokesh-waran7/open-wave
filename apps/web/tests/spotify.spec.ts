import { expect, test } from '@playwright/test';

const flagEnabled =
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.SPOTIFY_BETA_ENABLED ===
  'true';

test('Spotify beta flag-off hides Settings and Search Spotify UI', async ({ page }) => {
  test.skip(flagEnabled, 'Runs only when SPOTIFY_BETA_ENABLED is false');

  await page.route('**/api/v1/auth/refresh', (r) => r.fulfill({ status: 401, json: { status: 401 } }));
  await page.route('**/api/v1/search*', (r) =>
    r.fulfill({
      json: {
        query: 'tamil',
        tracks: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
        artists: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
        albums: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
      },
    }),
  );

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page.getByText('Spotify (private beta)')).toHaveCount(0);

  await page.goto('/search');
  await expect(page.getByText('Connect Spotify to search its catalog')).toHaveCount(0);
  await page.getByLabel('Search music').fill('tamil');
  await expect(page.getByText('From Spotify')).toHaveCount(0);
});

test('Spotify beta at 390px renders Connect card on Settings and Search without horizontal overflow when flag is on', async ({ page }) => {
  test.skip(!flagEnabled, 'Runs only when SPOTIFY_BETA_ENABLED=true');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/v1/auth/refresh', (r) => r.fulfill({ status: 401, json: { status: 401 } }));

  await page.goto('/settings');
  await expect(page.getByText('Spotify (private beta)')).toBeVisible();
  await expect(page.getByText(/Connect Spotify to search its catalog/i)).toBeVisible();
  const connectBtn = page.getByRole('button', { name: /Connect Spotify/i });
  await expect(connectBtn).toBeVisible();
  const box = await connectBtn.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBeGreaterThanOrEqual(44);

  await page.goto('/search');
  await expect(page.getByText('From Spotify')).toBeVisible();
  await expect(page.getByText('Connect Spotify to search its catalog')).toBeVisible();

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
});
