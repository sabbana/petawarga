import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.describe('PetaWarga Phase 1 mobile smoke (360px, synthetic fixtures only)', () => {
  test('privacy, manifest, static-only sw, auth -> workspace -> areas -> map -> insights -> offline banner', async ({
    page,
    context,
    request,
  }) => {
    const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:4000';

    // 0. Landing page & Login visual/interactive checks (320px & 1440px)
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Kenal tetangga, sigap satu kampung/i })).toBeVisible();
    await page.getByRole('button', { name: /Jelajahi denah/i }).click();
    await expect(page.getByRole('tab', { name: 'Denah' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('img', { name: /Ilustrasi denah/i })).toBeVisible();
    await page.getByRole('button', { name: 'Jeda animasi' }).click();
    await expect(page.getByRole('button', { name: 'Putar animasi' })).toBeVisible();
    await page.getByRole('tab', { name: 'Jembatan Roboh' }).click();
    await expect(page.getByText('Jembatan Kali Barat Terputus').first()).toBeVisible();
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `landing overflow at ${width}px`).toBeLessThanOrEqual(1);
    }
    await expect(page.getByText('Ilustrasi denah')).toBeVisible();

    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Masuk ke PetaWarga/i })).toBeVisible();
    await page.getByRole('button', { name: 'Tampilkan kata sandi' }).click();
    await expect(page.getByLabel('Kata sandi', { exact: true })).toHaveAttribute('type', 'text');
    await page.getByRole('link', { name: 'Lupa kata sandi?' }).click();
    await expect(page).toHaveURL(/\/forgot-password/);
    await expect(page.getByRole('heading', { name: 'Reset kata sandi' })).toBeVisible();
    await page.goto('/login');

    // 1. Privacy notice, PWA manifest, and static-only service worker
    const manifestRes = await request.get(`${baseURL}/manifest.webmanifest`);
    expect(manifestRes.ok()).toBe(true);
    const manifestJson = (await manifestRes.json()) as { short_name?: string; display?: string };
    expect(manifestJson.short_name).toBe('PetaWarga');
    expect(manifestJson.display).toBe('standalone');

    const swRes = await request.get(`${baseURL}/sw.js`);
    expect(swRes.ok()).toBe(true);
    expect(await swRes.text()).toContain("if (url.pathname.startsWith('/api/')) return;");

    await page.goto('/privacy');
    await expect(page.getByRole('heading', { name: /Pemberitahuan Privasi/i })).toBeVisible();

    // 2. Register synthetic user
    const tag = randomUUID().slice(0, 8);
    const email = `pw-e2e-${tag}@example.test`;
    const password = `SynthPass!${tag}Aa`;

    await page.goto('/register');
    await page.getByLabel(/Nama tampilan/i).fill(`Synthetic ${tag}`);
    await page.getByLabel(/Email/i).fill(email);
    await page.getByLabel('Kata sandi (min. 10 karakter)', { exact: true }).fill(password);
    await page.getByRole('button', { name: /Buat Akun/i }).click();

    await page.waitForURL('**/workspaces');
    await expect(page.getByRole('heading', { name: 'Ruang kerja', exact: true })).toBeVisible();

    // 3. Create private workspace via modal dialog
    const wsName = `Synthetic WS ${tag}`;
    await page.getByRole('button', { name: /Buat ruang kerja/i }).first().click();
    await page.getByLabel('Nama ruang kerja').fill(wsName);
    await page.getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(page.getByText(wsName)).toBeVisible();

    // 4. Open Areas page
    await page.getByRole('link', { name: /Kelola area/i }).first().click();
    await page.waitForURL('**/areas');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // 5. Navigate across AppShell menu (Rumah, Warga, Progres, Pengaturan)
    const workspaceId = page.url().split('/workspaces/')[1]?.split('/')[0];
    expect(workspaceId).toBeTruthy();

    await page.goto(`/workspaces/${workspaceId}/houses`);
    await expect(page.getByRole('heading', { name: /Rumah terdaftar/i })).toBeVisible();

    await page.goto(`/workspaces/${workspaceId}/people`);
    await expect(page.getByRole('heading', { name: 'Warga', exact: true })).toBeVisible();

    await page.goto(`/workspaces/${workspaceId}/settings`);
    await expect(page.getByRole('heading', { name: 'Pengaturan', exact: true })).toBeVisible();
    await expect(page.getByText(/Keanggotaan tertutup/i).first()).toBeVisible();
    await expect(page.getByText(/Backup data & arsip ruang kerja/i)).toBeVisible();
    await expect(page.getByText(/Komunitas & moderasi/i)).toBeVisible();

    await page.goto('/community');
    await expect(page.getByRole('heading', { name: /Jelajahi komunitas/i })).toBeVisible();

    await page.goto(`/workspaces/${workspaceId}/insights`);
    await expect(page.getByRole('heading', { name: /Ringkasan Lingkungan/i })).toBeVisible();
    await expect(page.getByText('0%').first()).toBeVisible();

    // 6. Navigate to Map (verify search bar, legend, list fallback, and zero horizontal overflow across 6 viewports)
    await page.goto(`/workspaces/${workspaceId}/map`);
    await expect(page.getByRole('heading', { name: 'Peta Lingkungan' })).toBeVisible();
    await expect(page.getByRole('search')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Keterangan warna peta' })).toBeVisible();

    for (const width of [320, 360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: width < 620 ? 740 : 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    }

    await page.setViewportSize({ width: 360, height: 740 });
    await page.getByRole('button', { name: /Filter dan alat peta/i }).click();
    await expect(page.getByLabel('Filter klasifikasi bangunan')).toBeVisible();
    await expect(page.getByLabel('Filter status perkenalan')).toBeVisible();
    await expect(page.getByLabel('Filter status hunian')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Daftar' })).toBeVisible();
    await page.getByRole('tab', { name: 'Daftar' }).click();
    await expect(page.getByLabel('Longitude')).toBeVisible();

    // 7. Offline banner renders offline and clears on reconnect
    await context.setOffline(true);
    await expect(page.getByRole('alert').filter({ hasText: /offline/i })).toBeVisible();
    await context.setOffline(false);
    await expect(page.getByText(/Anda sedang offline/i)).toHaveCount(0);
  });
});
