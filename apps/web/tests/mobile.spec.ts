import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR = 'test-results/mobile';

const mockTracks = [
  {
    id: '00000000-0000-0000-0000-000000000001',
    title: 'Tiruvalluvar Sacred Kural Chapter One Praise of God',
    artistId: '00000000-0000-0000-0000-000000000010',
    artistName: 'Thiruvalluvar Classical Ensemble Chennai',
    albumId: '00000000-0000-0000-0000-000000000100',
    albumTitle: 'Sacred Kurals',
    coverUrl: null,
    durationSec: 215,
    genre: 'Tamil',
    language: 'Tamil',
    streamUrl: 'https://example.com/tamil-1.mp3',
    bitrate: 192,
    licenseType: 'Public Domain',
    licenseUrl: 'https://creativecommons.org/publicdomain/mark/1.0/',
    source: 'INTERNET_ARCHIVE',
    externalId: 'ia-tamil-1',
    downloadAllowed: true,
  },
  {
    id: '00000000-0000-0000-0000-000000000002',
    title: 'Open Horizon Ambient Breeze Extended Version',
    artistId: '00000000-0000-0000-0000-000000000011',
    artistName: 'Free Sound Collective',
    albumId: null,
    albumTitle: null,
    coverUrl: null,
    durationSec: 184,
    genre: 'Ambient',
    language: null,
    streamUrl: 'https://example.com/ambient-2.mp3',
    bitrate: 192,
    licenseType: 'CC BY-NC-ND',
    licenseUrl: 'https://creativecommons.org/licenses/by-nc-nd/4.0/',
    source: 'JAMENDO',
    externalId: 'jam-2',
    downloadAllowed: true,
  },
];

const mockAlbums = [
  {
    id: '00000000-0000-0000-0000-000000000100',
    artistId: '00000000-0000-0000-0000-000000000010',
    artistName: 'Thiruvalluvar Ensemble',
    title: 'Sacred Kurals',
    coverUrl: null,
    releaseDate: '2025-01-01',
    source: 'INTERNET_ARCHIVE',
    externalId: 'alb-1',
  },
  {
    id: '00000000-0000-0000-0000-000000000101',
    artistId: '00000000-0000-0000-0000-000000000011',
    artistName: 'Free Sound Collective',
    title: 'Open Horizon',
    coverUrl: null,
    releaseDate: '2025-02-01',
    source: 'JAMENDO',
    externalId: 'alb-2',
  },
];

for (const width of [360, 390, 430]) {
  test(`mobile layout at ${width}px has no horizontal overflow, single-line badge, and visible bottom tab bar`, async ({ page }) => {
    const height = width === 360 ? 800 : width === 390 ? 844 : 932;
    await page.setViewportSize({ width, height });

    await page.route('**/api/v1/auth/refresh', (route) =>
      route.fulfill({ status: 401, json: { status: 401, message: 'No session' } }),
    );
    await page.route('**/api/v1/home*', (route) =>
      route.fulfill({
        json: {
          featuredTracks: { items: mockTracks, page: 0, size: 20, totalElements: 2, totalPages: 1, hasNext: false },
          newReleases: { items: mockAlbums, page: 0, size: 20, totalElements: 2, totalPages: 1, hasNext: false },
          genres: ['Tamil', 'Ambient', 'Carnatic', 'Hindi', 'World'],
          tamilTracks: { items: [mockTracks[0]], page: 0, size: 20, totalElements: 1, totalPages: 1, hasNext: false },
        },
      }),
    );
    await page.route('**/api/v1/search*', (route) =>
      route.fulfill({
        json: {
          query: 'Tamil',
          tracks: { items: mockTracks, page: 0, size: 20, totalElements: 2, totalPages: 1, hasNext: false },
          artists: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
          albums: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, hasNext: false },
        },
      }),
    );

    await page.goto('/');
    await expect(page.getByText('Listen Free, No Ads')).toBeVisible();

    // Bottom tab bar visible with all 5 tabs
    const bottomNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(bottomNav).toBeVisible();
    for (const label of ['Home', 'Search', 'Library', 'Jam', 'Settings']) {
      await expect(bottomNav.getByRole('link', { name: label })).toBeVisible();
    }

    // No horizontal overflow
    const homeOverflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(homeOverflow.scrollWidth).toBeLessThanOrEqual(homeOverflow.clientWidth);

    // License badge stays on one line
    const badgeLink = page.getByRole('link', { name: /Public Domain/i }).first();
    await expect(badgeLink).toBeVisible();
    const badgeBox = await badgeLink.boundingBox();
    expect(badgeBox).not.toBeNull();
    expect(badgeBox!.height).toBeLessThanOrEqual(26);

    await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-home-${width}.png` });

    // Tap long-title track -> MiniPlayer -> FullPlayer at 360/390/430 px
    await page.getByText('Open Horizon Ambient Breeze Extended Version').first().click();
    const miniPlayer = page.getByRole('region', { name: 'Mini player' });
    await expect(miniPlayer).toBeVisible();
    if (width === 360) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-player-360.png` });
    }

    // Expand FullPlayer
    await miniPlayer.getByRole('button').first().click();
    const fullPlayer = page.getByRole('dialog', { name: 'Full screen player' });
    await expect(fullPlayer).toBeVisible();
    await expect(fullPlayer.getByRole('slider', { name: 'Seek position' })).toBeVisible();
    await expect(fullPlayer.getByRole('button', { name: /^(Play|Pause)$/i })).toBeVisible();
    await expect(fullPlayer.getByRole('button', { name: 'Next track' })).toBeVisible();
    await expect(fullPlayer.getByRole('button', { name: 'Previous track' })).toBeVisible();
    await expect(fullPlayer.getByRole('button', { name: 'Toggle queue' })).toBeVisible();

    const fullPlayerOverflow = await page.evaluate(() => {
      const dialog = document.querySelector('[aria-label="Full screen player"]');
      return {
        docScrollWidth: document.documentElement.scrollWidth,
        docClientWidth: document.documentElement.clientWidth,
        dialogScrollWidth: dialog ? dialog.scrollWidth : 0,
        dialogClientWidth: dialog ? dialog.clientWidth : 0,
      };
    });
    expect(fullPlayerOverflow.docScrollWidth).toBeLessThanOrEqual(fullPlayerOverflow.docClientWidth);
    expect(fullPlayerOverflow.dialogScrollWidth).toBeLessThanOrEqual(fullPlayerOverflow.dialogClientWidth);

    if (width === 390) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-fullplayer-390.png` });
    }

    await fullPlayer.getByRole('button', { name: 'Minimize player' }).click();
    await expect(fullPlayer).toBeHidden();

    if (width === 390) {
      await bottomNav.getByRole('link', { name: 'Jam' }).click();
      await expect(page.getByRole('heading', { name: 'Jam — Listen Together' })).toBeVisible();
      await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-jam-390.png` });
    }

    if (width === 360) {
      // Check Search, Library, Jam, Settings at 360px for zero horizontal overflow
      for (const routePath of ['/search', '/library', '/jam', '/settings']) {
        await page.goto(routePath);
        await expect(bottomNav).toBeVisible();
        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
        if (routePath === '/jam') {
          await page.screenshot({ path: `${SCREENSHOT_DIR}/mobile-jam-360.png` });
        }
      }
    }
  });
}
