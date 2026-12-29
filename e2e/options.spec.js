import { test, expect } from './harness.js';

const TALL_PAGE = '<div id="content" style="height: 3000px"></div>';

test.describe('velocityActive', () => {
  test('passes velocity normalized by velocityMax and signed by scroll direction', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        velocityActive: true,
        velocityMax: 100,
        scenes: [{ start: 0, end: 2000, effect: e2e.recorder('scene') }]
      }).start();
    });

    expect((await harness.last('scene')).velocity).toBe(0);

    await harness.scrollTo({ y: 50 });
    expect((await harness.last('scene')).velocity).toBe(0.5);

    await harness.scrollTo({ y: 450 });
    expect((await harness.last('scene')).velocity, 'clamped to velocityMax').toBe(1);

    await harness.scrollTo({ y: 425 });
    expect((await harness.last('scene')).velocity).toBe(-0.25);

    await harness.scrollTo({ y: 0 });
    expect((await harness.last('scene')).velocity).toBe(-1);
  });

  test('passes zero velocity when velocityActive is off', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 0, end: 2000, effect: e2e.recorder('scene') }] }).start();
    });

    await harness.scrollTo({ y: 500 });
    expect((await harness.last('scene')).velocity).toBe(0);
  });
});

test.describe('transitionActive', () => {
  test('eases progress towards the scroll position over multiple frames', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({
        transitionActive: true,
        transitionFriction: 0.8,
        scenes: [{ start: 0, end: 2000, effect: e2e.recorder('scene') }]
      });
      window.scroller.start();
    });
    const callsBefore = (await harness.calls('scene')).length;

    await page.evaluate(() => window.scrollTo(0, 1000));
    await expect.poll(() => harness.progress('scene')).toBe(0.5);

    const progresses = (await harness.calls('scene')).slice(callsBefore).map(call => call.progress);
    expect(progresses.length, 'intermediate frames').toBeGreaterThan(5);
    expect(progresses[0]).toBeGreaterThan(0);
    expect(progresses[0]).toBeLessThan(0.5);
    progresses.slice(1).forEach((progress, i) => expect(progress).toBeGreaterThan(progresses[i]));

    expect(await page.evaluate(() => window.scroller.currentProgress.p)).toBe(1000);
  });

  test('resetProgress() snaps the eased progress without transitioning', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    const currentProgress = await page.evaluate(() => {
      const { e2e } = window;
      const scroller = e2e.create({
        transitionActive: true,
        scenes: [{ start: 0, end: 2000, effect: e2e.recorder('scene') }]
      });
      scroller.start();
      scroller.resetProgress({ y: 800 });
      return { ...scroller.currentProgress };
    });

    expect(currentProgress).toEqual({ p: 800, prevP: 800, vp: 0 });
  });
});

test.describe('clampToScrollRange', () => {
  test('clamps progress to [0, maxScroll] of the real document', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);

    const result = await page.evaluate(() => {
      const { e2e } = window;
      const maxScroll = document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const clamped = e2e.create({ clampToScrollRange: true, scenes: [{ start: 0, end: 100, effect: () => {} }] });
      const unclamped = e2e.create({ scenes: [{ start: 0, end: 100, effect: () => {} }] });
      clamped.start();
      unclamped.start();

      clamped.resetProgress({ y: 99999 });
      const over = clamped.progress.p;
      clamped.resetProgress({ y: -500 });
      const under = clamped.progress.p;
      unclamped.resetProgress({ y: 99999 });

      return { maxScroll, over, under, unclamped: unclamped.progress.p };
    });

    expect(result.maxScroll).toBe(2400);
    expect(result.over).toBe(2400);
    expect(result.under).toBe(0);
    expect(result.unclamped).toBe(99999);
  });

  test('re-measures maxScroll when content resizes with observeContentResize', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({
        clampToScrollRange: true,
        observeContentResize: true,
        scenes: [{ start: 0, end: 100, effect: () => {} }]
      });
      window.scroller.start();
      document.getElementById('content').style.height = '4000px';
    });

    await expect.poll(() => page.evaluate(() => {
      window.scroller.resetProgress({ y: 99999 });
      return window.scroller.progress.p;
    })).toBe(3400);
  });

  test('follows content added past the first child of an element root with observeContentResize', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" style="height: 500px; overflow-y: auto">
        <div style="height: 1500px"></div>
      </div>`);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({
        root: document.getElementById('scroller'),
        clampToScrollRange: true,
        observeContentResize: true,
        observeViewportEntry: false,
        scenes: [{ start: '50%', end: '100%', effect: e2e.recorder('scene') }]
      });
      window.scroller.start();
    });

    await harness.scrollTo({ y: 750, target: '#scroller' });
    expect(await harness.last('scene')).toMatchObject({ start: 500, end: 1000, progress: 0.5 });

    // maxScroll 1000 -> 2000: the scene moves to 1000 -> 2000
    await page.evaluate(() => {
      const added = document.createElement('div');
      added.style.height = '1000px';
      document.getElementById('scroller').append(added);
    });

    await expect.poll(() => harness.last('scene')).toMatchObject({ start: 1000, end: 2000, progress: 0 });

    await harness.scrollTo({ y: 1500, target: '#scroller' });
    expect(await harness.progress('scene')).toBe(0.5);
    expect(await page.evaluate(() => window.scroller.progress.p)).toBe(1500);

    // a removed child shrinks the range back
    await page.evaluate(() => document.getElementById('scroller').lastElementChild.remove());
    await expect.poll(() => harness.last('scene')).toMatchObject({ start: 500, end: 1000 });
  });
});
