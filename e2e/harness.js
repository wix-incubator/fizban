import { test as base, expect } from '@playwright/test';

/**
 * Node-side wrapper around the in-page `window.e2e` helpers (see fixtures/harness.js).
 */
class Harness {
  constructor (page) {
    this.page = page;
  }

  mount (html, css = '') {
    return this.page.evaluate(([html, css]) => window.e2e.mount(html, css), [html, css]);
  }

  scrollTo (position) {
    return this.page.evaluate(position => window.e2e.scrollTo(position), position);
  }

  scrollPosition (options = {}) {
    return this.page.evaluate(options => window.e2e.scrollPosition(options), options);
  }

  settle (frames = 3) {
    return this.page.evaluate(frames => window.e2e.frames(frames), frames);
  }

  /**
   * Wait past fizban's 100ms resize debounce, including the refresh scheduled by ResizeObserver's initial notification.
   */
  waitForDebounce () {
    return this.page.evaluate(async () => {
      await new Promise(resolve => window.setTimeout(resolve, 250));
      await window.e2e.frames();
    });
  }

  calls (name) {
    return this.page.evaluate(name => window.e2e.calls[name] || [], name);
  }

  last (name) {
    return this.page.evaluate(name => window.e2e.last(name), name);
  }

  progress (name) {
    return this.page.evaluate(name => window.e2e.last(name)?.progress, name);
  }

  supportsNativeTimelines () {
    return this.page.evaluate(() => window.e2e.supportsNativeTimelines());
  }

  sample (options) {
    return this.page.evaluate(options => window.e2e.sample(options), options);
  }
}

export const test = base.extend({
  harness: async ({ page }, use) => {
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));

    await page.goto('/e2e/fixtures/index.html');
    await page.waitForFunction(() => window.e2e);

    await use(new Harness(page));

    expect(pageErrors, 'uncaught errors in page').toEqual([]);
  }
});

export { expect };

/**
 * Skip the current test when the browser lacks native ScrollTimeline/ViewTimeline to compare against.
 *
 * @param {Harness} harness
 */
export async function requireNativeTimelines (harness) {
  test.skip(!(await harness.supportsNativeTimelines()), 'native scroll-driven animations are not supported');
}

/**
 * Assert that fizban's progress matches the native timeline's progress on every sampled position.
 *
 * @param {Array<{position: number, results: Object<string, {fizban: number, native: number}>}>} rows
 */
export function expectNativeParity (rows) {
  expect(rows.length).toBeGreaterThan(0);

  for (const { position, results } of rows) {
    for (const [name, { fizban, native }] of Object.entries(results)) {
      expect(native, `native reference for "${name}" @ ${position}px`).not.toBeNull();
      expect(fizban, `"${name}" @ ${position}px`).toBeCloseTo(native, 2);
    }
  }
}

/**
 * Evenly spaced positions from 0 to max (inclusive).
 *
 * @param {number} max
 * @param {number} [steps]
 * @return {number[]}
 */
export function positionsUpTo (max, steps = 16) {
  return Array.from({ length: steps + 1 }, (_, i) => Math.round(max * i / steps));
}
