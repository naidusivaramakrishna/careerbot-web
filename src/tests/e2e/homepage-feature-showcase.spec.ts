import { expect, test } from '@playwright/test';

const affectedWidths = [961, 1179, 1180] as const;
const homepageUrl = process.env.PLAYWRIGHT_TEST_BASE_URL ?? '/';

test.describe('Homepage feature showcase', () => {
  test('keeps each feature preview inside its grid column at the responsive scale boundary', async ({ page }) => {
    for (const width of affectedWidths) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(homepageUrl);

      const metrics = await page.locator('#feature-resume .homepage-feature-preview').evaluate((preview) => {
        const previewBox = preview.getBoundingClientRect();
        const visualColumnBox = preview.parentElement?.getBoundingClientRect();

        if (!visualColumnBox) throw new Error('The feature preview has no grid-column wrapper.');

        return {
          previewWidth: previewBox.width,
          columnWidth: visualColumnBox.width,
          previewLeft: previewBox.left,
          previewRight: previewBox.right,
          columnLeft: visualColumnBox.left,
          columnRight: visualColumnBox.right,
          documentWidth: document.documentElement.scrollWidth,
          viewportWidth: document.documentElement.clientWidth,
        };
      });

      // A one-pixel allowance covers browser sub-pixel rounding at 1180px.
      expect(metrics.previewWidth, `${width}px: preview width`).toBeLessThanOrEqual(metrics.columnWidth + 1);
      expect(metrics.previewLeft, `${width}px: preview left edge`).toBeGreaterThanOrEqual(metrics.columnLeft - 1);
      expect(metrics.previewRight, `${width}px: preview right edge`).toBeLessThanOrEqual(metrics.columnRight + 1);
      expect(metrics.documentWidth, `${width}px: document has no horizontal overflow`).toBeLessThanOrEqual(metrics.viewportWidth + 1);
    }
  });

  test('updates the sticky feature navigation as the related section enters the viewport', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(homepageUrl);

    const resumeLink = page.getByRole('link', { name: 'Resume Builder' });
    const atsLink = page.getByRole('link', { name: 'ATS Scan' });
    await expect(resumeLink).toHaveAttribute('aria-current', 'location');

    await page.locator('#feature-ats').evaluate((section) => {
      window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 170, behavior: 'instant' });
    });

    await expect(atsLink).toHaveAttribute('aria-current', 'location');
    await expect(resumeLink).not.toHaveAttribute('aria-current');
  });
});
