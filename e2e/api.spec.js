import { test, expect } from './harness.js';

const TALL_PAGE = '<div id="content" style="height: 3000px"></div>';

test.describe('module exports', () => {
  test('exposes Scroll and its helpers as named exports', async ({ harness, page }) => {
    const exports = await page.evaluate(() => Object.fromEntries(
      Object.entries(window.e2e.fizban).map(([key, value]) => [key, typeof value])
    ));

    expect(exports).toEqual({
      Scroll: 'function',
      resolveScrollSource: 'function',
      getScrollMetrics: 'function',
      getIsDocumentRoot: 'function'
    });
  });

  test('Scroll instances expose the public lifecycle methods and progress state', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);

    const surface = await page.evaluate(() => {
      const scroll = window.e2e.create({ scenes: [] });
      const methods = [
        'start', 'pause', 'destroy', 'resetProgress', 'tick', 'lerp',
        'setupEvent', 'removeEvent', 'setupEffect', 'removeEffect',
        'measure', 'refresh', 'addScenes', 'removeScenes'
      ];

      return {
        methods: Object.fromEntries(methods.map(name => [name, typeof scroll[name]])),
        progress: scroll.progress,
        currentProgress: scroll.currentProgress,
        effect: scroll.effect
      };
    });

    expect(Object.values(surface.methods).every(type => type === 'function')).toBe(true);
    expect(surface.progress).toEqual({ p: 0, prevP: 0, vp: 0 });
    expect(surface.currentProgress).toEqual({ p: 0, prevP: 0, vp: 0 });
    expect(surface.effect).toBeNull();
  });
});

test.describe('constructor', () => {
  test('defaults root to window and contentRoot to body', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);

    const result = await page.evaluate(() => {
      const scroll = window.e2e.create({ scenes: [] });
      return {
        rootIsWindow: scroll.config.root === window,
        contentRootIsBody: scroll.config.contentRoot === document.body
      };
    });

    expect(result).toEqual({ rootIsWindow: true, contentRootIsBody: true });
  });

  for (const rootName of ['body', 'documentElement', 'scrollingElement']) {
    test(`normalizes document.${rootName} root to window`, async ({ harness, page }) => {
      await harness.mount(TALL_PAGE);

      const rootIsWindow = await page.evaluate(rootName => {
        const scroll = window.e2e.create({ root: document[rootName], scenes: [] });
        return scroll.config.root === window;
      }, rootName);

      expect(rootIsWindow).toBe(true);
    });
  }

  test('uses the first child of an element root as contentRoot unless one is given', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" style="height: 300px; overflow: auto">
        <div id="first" style="height: 1000px"></div>
        <div id="second" style="height: 1000px"></div>
      </div>`);

    const result = await page.evaluate(() => {
      const root = document.getElementById('scroller');
      const implicit = window.e2e.create({ root, scenes: [] });
      const explicit = window.e2e.create({ root, contentRoot: document.getElementById('second'), scenes: [] });

      return {
        implicitRoot: implicit.config.root === root,
        implicitContent: implicit.config.contentRoot.id,
        explicitContent: explicit.config.contentRoot.id
      };
    });

    expect(result).toEqual({ implicitRoot: true, implicitContent: 'first', explicitContent: 'second' });
  });
});

test.describe('lifecycle', () => {
  test('start() syncs effects to the current scroll position without waiting for a scroll event', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await harness.scrollTo({ y: 600 });

    const progress = await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 100, end: 1100, effect: e2e.recorder('scene') }] }).start();
      return e2e.last('scene').progress;
    });

    expect(progress).toBe(0.5);
  });

  test('maps scroll position to progress before, inside, and after a start/end scene', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 100, end: 1100, effect: e2e.recorder('scene') }] }).start();
    });

    const expectations = [[0, 0], [100, 0], [350, 0.25], [600, 0.5], [1100, 1], [2000, 1], [350, 0.25]];

    for (const [y, expected] of expectations) {
      await harness.scrollTo({ y });
      expect(await harness.progress('scene'), `progress @ ${y}px`).toBeCloseTo(expected, 5);
    }
  });

  test('resolves end from start + duration and passes the resolved scene to the effect', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 200, duration: 400, effect: e2e.recorder('scene') }] }).start();
    });

    await harness.scrollTo({ y: 300 });

    expect(await harness.last('scene')).toMatchObject({ start: 200, end: 600, duration: 400, progress: 0.25 });
  });

  test('runs every scene on each update', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        scenes: [
          { start: 0, end: 1000, effect: e2e.recorder('first') },
          { start: 500, end: 1500, effect: e2e.recorder('second') }
        ]
      }).start();
    });

    await harness.scrollTo({ y: 750 });

    expect(await harness.progress('first')).toBe(0.75);
    expect(await harness.progress('second')).toBe(0.25);
  });

  test('pause() stops reacting to scroll and start() resumes from the current position', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({ scenes: [{ start: 0, end: 1000, effect: e2e.recorder('scene') }] });
      window.scroller.start();
    });

    await harness.scrollTo({ y: 250 });
    expect(await harness.progress('scene')).toBe(0.25);

    await page.evaluate(() => window.scroller.pause());
    const callsWhilePaused = (await harness.calls('scene')).length;
    await harness.scrollTo({ y: 500 });
    expect((await harness.calls('scene')).length).toBe(callsWhilePaused);

    await page.evaluate(() => window.scroller.start());
    expect(await harness.progress('scene')).toBe(0.5);

    await harness.scrollTo({ y: 750 });
    expect(await harness.progress('scene')).toBe(0.75);
  });

  test('addScenes() runs a scene added while running at the current position, removeScenes() stops it', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({ scenes: [{ start: 0, end: 1000, effect: e2e.recorder('first') }] });
      window.scroller.start();
    });
    await harness.scrollTo({ y: 300 });

    await page.evaluate(() => {
      const { e2e } = window;
      window.added = {
        start: 200,
        end: 400,
        effect: e2e.recorder('added'),
        destroy: () => { e2e.destroyed.added = true; }
      };
      window.scroller.addScenes([window.added]);
    });
    expect(await harness.calls('added')).toEqual([expect.objectContaining({ progress: 0.5 })]);

    await harness.scrollTo({ y: 350 });
    expect(await harness.progress('added')).toBe(0.75);

    await page.evaluate(() => window.scroller.removeScenes([window.added]));
    expect(await page.evaluate(() => window.e2e.destroyed.added)).toBe(true);

    const calls = (await harness.calls('added')).length;
    await harness.scrollTo({ y: 600 });
    expect((await harness.calls('added')).length).toBe(calls);
    expect(await harness.progress('first')).toBe(0.6);
  });

  test('refresh() re-resolves offsets after a layout change that is not observed', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({ scenes: [{ start: '0%', end: '100%', effect: e2e.recorder('scene') }] });
      window.scroller.start();
    });
    await harness.scrollTo({ y: 600 });
    const before = await harness.last('scene');

    await page.evaluate(() => {
      document.getElementById('content').style.height = '6000px';
      window.scroller.refresh();
    });
    const after = await harness.last('scene');

    expect(after.end).toBeGreaterThan(before.end);
    expect(after.progress).toBeCloseTo(600 / after.end, 5);
    expect(after.velocity).toBe(0);
  });

  test('destroy() runs scene destroy callbacks and stops reacting to scroll', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({
        scenes: [
          { start: 0, end: 1000, effect: e2e.recorder('a'), destroy: () => { e2e.destroyed.a = (e2e.destroyed.a || 0) + 1; } },
          { start: 0, end: 1000, effect: e2e.recorder('b'), destroy: () => { e2e.destroyed.b = (e2e.destroyed.b || 0) + 1; } }
        ]
      });
      window.scroller.start();
    });
    await harness.scrollTo({ y: 100 });

    const state = await page.evaluate(() => {
      window.scroller.destroy();
      return { destroyed: { ...window.e2e.destroyed }, effect: window.scroller.effect };
    });
    expect(state).toEqual({ destroyed: { a: 1, b: 1 }, effect: null });

    const callsBefore = (await harness.calls('a')).length;
    await harness.scrollTo({ y: 900 });
    expect((await harness.calls('a')).length).toBe(callsBefore);
  });

  test('resetProgress({x, y}) scrolls the root and syncs internal progress', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({ scenes: [{ start: 0, end: 1200, effect: e2e.recorder('scene') }] });
      window.scroller.start();
    });

    const state = await page.evaluate(() => {
      window.scroller.resetProgress({ x: 0, y: 600 });
      return { scrollY: window.scrollY, progress: { ...window.scroller.progress } };
    });

    expect(state).toEqual({ scrollY: 600, progress: { p: 600, prevP: 600, vp: 0 } });

    await harness.settle();
    expect(await harness.progress('scene')).toBe(0.5);
  });

  test('resetProgress() without a position reads the root\'s current scroll offset', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({ scenes: [{ start: 0, end: 1200, effect: e2e.recorder('scene') }] });
      window.scroller.start();
      window.scroller.pause();
    });
    await harness.scrollTo({ y: 450 });

    const progress = await page.evaluate(() => {
      window.scroller.resetProgress();
      return { ...window.scroller.progress };
    });

    expect(progress).toEqual({ p: 450, prevP: 450, vp: 0 });
  });
});

test.describe('scroll event handling', () => {
  test('coalesces multiple scroll updates within a frame into a single effect call', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 0, end: 1000, effect: e2e.recorder('scene') }] }).start();
    });
    const callsBefore = (await harness.calls('scene')).length;

    await page.evaluate(async () => {
      window.scrollTo(0, 100);
      window.scrollTo(0, 200);
      window.scrollTo(0, 300);
      await window.e2e.frames();
    });

    const calls = await harness.calls('scene');
    expect(calls.length - callsBefore).toBe(1);
    expect(calls.at(-1).progress).toBe(0.3);
  });

  test('skips effects when the scroll position did not change', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 0, end: 1000, effect: e2e.recorder('scene') }] }).start();
    });
    await harness.scrollTo({ y: 400 });
    const callsBefore = (await harness.calls('scene')).length;

    await page.evaluate(async () => {
      window.dispatchEvent(new Event('scroll'));
      await window.e2e.frames();
    });

    expect((await harness.calls('scene')).length).toBe(callsBefore);
  });

  test('responds to real mouse wheel scrolling', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ start: 0, end: 2000, effect: e2e.recorder('scene') }] }).start();
    });

    await page.mouse.move(400, 300);
    await page.mouse.wheel(0, 500);

    await expect.poll(async () => {
      const before = await harness.scrollPosition();
      await harness.settle();
      return before > 0 && before === await harness.scrollPosition();
    }, { message: 'wheel scrolling settles' }).toBe(true);

    const y = await harness.scrollPosition();
    expect(await harness.progress('scene')).toBeCloseTo(y / 2000, 3);
  });
});
