import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.describe('PetaWarga Phase 4 Incident Layer & Public Map (360px/393px/1280px, synthetic)', () => {
  test('switches to Kejadian layer, reports synthetic flood, shares public link, and verifies anonymous /incidents/[token] with zero overflow', async ({
    page,
    browser,
  }) => {
    const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:4000';
    const tag = randomUUID().slice(0, 8);
    const email = `pw-inc-ui-${tag}@example.test`;
    const password = `SynthPass!${tag}Aa`;
    const wsName = `Synth Kejadian ${tag}`;
    const incidentTitle = `Banjir Uji ${tag}`;

    await page.setViewportSize({ width: 393, height: 851 });
    await page.goto('/register');
    await page.getByLabel(/Nama tampilan/i).fill(`Synthetic ${tag}`);
    await page.getByLabel(/Email/i).fill(email);
    await page.getByLabel('Kata sandi (min. 10 karakter)', { exact: true }).fill(password);
    await page.getByRole('button', { name: /Buat Akun/i }).click();
    await page.waitForURL('**/workspaces');

    await page.getByRole('button', { name: /Buat workspace/i }).first().click();
    await page.getByLabel('Nama workspace').fill(wsName);
    await page.getByRole('button', { name: 'Buat', exact: true }).click();
    await expect(page.getByText(wsName)).toBeVisible();

    await page.getByRole('link', { name: /Kelola area/i }).first().click();
    await page.waitForURL('**/areas');
    const workspaceId = page.url().split('/workspaces/')[1]?.split('/')[0];
    expect(workspaceId).toBeTruthy();

    await page.goto(`/workspaces/${workspaceId}/map`);
    await expect(page.getByRole('heading', { name: 'Peta Lingkungan' })).toBeVisible();

    // Switch to Kejadian layer and verify zero horizontal overflow on 360px, 393px, 1280px.
    await page.getByRole('button', { name: 'Kejadian', exact: true }).click();
    for (const width of [360, 393, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `incident map overflow at ${width}px`).toBeLessThanOrEqual(1);
    }

    // Report a synthetic flood incident using List fallback (deterministic without WebGL canvas click).
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole('tab', { name: 'Daftar' }).click();
    await page.getByLabel('Judul kejadian').fill(incidentTitle);
    await page.getByLabel('Tinggi air (cm)').fill('55');
    await page.getByRole('button', { name: 'Simpan', exact: true }).click();

    await expect(page.getByText(incidentTitle).first()).toBeVisible();
    await expect(page.getByText('±55 cm').first()).toBeVisible();

    // Switch back to map tab to open "Bagikan Peta Kejadian" panel (OWNER).
    await page.getByRole('tab', { name: 'Peta' }).click();
    await page.getByRole('button', { name: /Bagikan Peta Kejadian/i }).click();
    await page.getByRole('button', { name: /Buat tautan peta kejadian/i }).click();
    await page.getByRole('button', { name: 'Buat tautan', exact: true }).click();

    const linkInput = page.getByRole('textbox', { name: 'Tautan peta kejadian', exact: true });
    await expect(linkInput).toBeVisible();
    const shareUrl = await linkInput.inputValue();
    expect(shareUrl).toContain('/incidents/');

    // Open public incident link in a completely anonymous browser context (zero cookies).
    const anonContext = await browser.newContext({
      viewport: { width: 393, height: 851 },
    });
    const anonPage = await anonContext.newPage();
    const targetUrl = shareUrl.startsWith('http') ? shareUrl : `${baseURL}${shareUrl}`;
    await anonPage.goto(targetUrl);

    await expect(anonPage).toHaveTitle(new RegExp(incidentTitle));
    await expect(anonPage.getByRole('heading', { name: wsName })).toBeVisible();
    await expect(anonPage.getByRole('heading', { name: incidentTitle })).toBeVisible();
    await expect(anonPage.getByText('±55 cm').first()).toBeVisible();
    await expect(anonPage.getByRole('link', { name: /Buat peta gratis di PetaWarga/i })).toBeVisible();
    // Default link is read-only: anonymous report button must be hidden until OWNER opts in.
    await expect(anonPage.getByRole('button', { name: /Laporkan kondisi/i })).toBeHidden();

    // OWNER opts in to citizen reports on the active link (Model A / D39).
    await page.getByRole('button', { name: 'Izinkan lapor', exact: true }).click();
    await expect(page.getByText(/Lapor warga: Aktif/i)).toBeVisible();

    // Anonymous citizen reloads and submits a report without signing in -> goes to moderation queue.
    const citizenReportTitle = `Laporan Warga ${tag}`;
    await anonPage.reload();
    await anonPage.getByRole('button', { name: /Laporkan kondisi/i }).click();
    await anonPage.getByLabel('Judul singkat').fill(citizenReportTitle);
    await anonPage.getByLabel(/Nama panggilan/i).fill('Warga Uji');
    await anonPage.getByRole('button', { name: /Kirim untuk dicek pengurus/i }).click();
    await expect(anonPage.getByText(/Laporan kamu sudah masuk/i)).toBeVisible();
    // Must stay hidden from public list before admin verification.
    await expect(anonPage.getByRole('heading', { name: citizenReportTitle })).toBeHidden();

    for (const width of [360, 393, 1280]) {
      await anonPage.setViewportSize({ width, height: 800 });
      const overflow = await anonPage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `public incident page overflow at ${width}px`).toBeLessThanOrEqual(1);
    }

    await anonContext.close();
  });
});
