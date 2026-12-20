import type { Page } from '@playwright/test';
import { logs } from '../src/data/logs';

/** Taps the corner pattern that opens the grown-ups' menu (data.logs.gesture). */
export async function tapPattern(page: Page): Promise<void> {
  const { width, height } = page.viewportSize() ?? { width: 360, height: 640 };
  for (const corner of logs.gesture.pattern) {
    const x = corner.endsWith('left') ? 12 : width - 12;
    const y = corner.startsWith('top') ? 12 : height - 12;
    await page.touchscreen.tap(x, y);
    await page.waitForTimeout(120);
  }
}
