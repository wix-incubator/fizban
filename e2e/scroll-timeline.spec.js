import { test, expect, requireNativeTimelines, expectNativeParity, positionsUpTo } from './harness.js';

const TALL_PAGE = '<div id="content" style="height: 3000px"></div>';

/*
 * fizban scene offsets next to the equivalent native `animation-range` of a ScrollTimeline.
 */
const SCROLL_RANGE_CASES = {
  'implicit end': { scene: { start: 0 }, native: { rangeStart: '0px', rangeEnd: 'normal' } },
  'pixels': { scene: { start: 100, end: 1300 }, native: { rangeStart: '100px', rangeEnd: '1300px' } },
  'percentages': { scene: { start: '10%', end: '90%' }, native: { rangeStart: '10%', rangeEnd: '90%' } },
  'vh with duration': { scene: { start: '50vh', duration: '200vh' }, native: { rangeStart: '50vh', rangeEnd: '250vh' } },
  'rem and calc()': { scene: { start: '5rem', end: 'calc(50% + 20vh)' }, native: { rangeStart: '5rem', rangeEnd: 'calc(50% + 20vh)' } },
  'value/unit objects': { scene: { start: { value: 10, unit: 'vh' }, end: { offset: 75 } }, native: { rangeStart: '10vh', rangeEnd: '75%' } },
  'offset with add': { scene: { start: { offset: '10%', add: '50px' }, end: 1500 }, native: { rangeStart: 'calc(10% + 50px)', rangeEnd: '1500px' } },
  'nested calc()': { scene: { start: 'calc((10% + 100px) * 2)', end: '2000px' }, native: { rangeStart: 'calc((10% + 100px) * 2)', rangeEnd: '2000px' } }
};

test.describe('scroll timeline offsets', () => {
  test('matches native ScrollTimeline progress for every offset syntax', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(TALL_PAGE);

    await page.evaluate(cases => {
      const { e2e } = window;
      const timeline = new ScrollTimeline({ source: document.documentElement, axis: 'block' });

      e2e.create({
        scenes: Object.entries(cases).map(([name, { scene }]) => ({ ...scene, effect: e2e.recorder(name) }))
      }).start();

      Object.entries(cases).forEach(([name, { native }]) => e2e.addNativeReference(name, timeline, native));
    }, SCROLL_RANGE_CASES);

    expectNativeParity(await harness.sample({
      positions: positionsUpTo(2400, 24),
      names: Object.keys(SCROLL_RANGE_CASES)
    }));
  });

  test('resolves units against the scroll range, viewport, and fonts of the root', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" style="height: 400px; overflow: auto; font-size: 20px">
        <div style="height: 2400px"></div>
      </div>`);

    const { resolved, expected } = await page.evaluate(() => {
      const { e2e } = window;
      const docEl = document.documentElement;
      const vw = docEl.clientWidth / 100;
      const vh = docEl.clientHeight / 100;
      const rem = parseFloat(getComputedStyle(docEl).fontSize);
      const maxScroll = 2400 - 400;

      const starts = {
        '25%': maxScroll * 0.25,
        '50vh': 50 * vh,
        '50svh': 50 * vh,
        '10vw': 10 * vw,
        '10dvw': 10 * vw,
        '10vmin': 10 * Math.min(vw, vh),
        '10vmax': 10 * Math.max(vw, vh),
        '2rem': 2 * rem,
        '2em': 40,
        'calc(10% + 2em)': maxScroll * 0.1 + 40,
        '-100px': -100
      };

      e2e.create({
        root: document.getElementById('scroller'),
        scenes: Object.keys(starts).map(start => ({ start, end: 5000, effect: e2e.recorder(start) }))
      }).start();

      return {
        resolved: Object.fromEntries(Object.keys(starts).map(start => [start, e2e.last(start).start])),
        expected: starts
      };
    });

    for (const [start, value] of Object.entries(expected)) {
      expect(resolved[start], start).toBeCloseTo(value, 5);
    }
  });
});

test.describe('resolveScrollSource', () => {
  const FIXTURE = `
    <div id="auto" style="height: 100px; overflow: auto">
      <div id="visible">
        <div id="clip" style="overflow: clip">
          <div id="subject"></div>
        </div>
      </div>
    </div>
    <div id="scroll-x" style="overflow-x: scroll">
      <div id="x-subject"></div>
    </div>
    <div id="plain">
      <div id="orphan"></div>
    </div>`;

  test('resolves root, self, and unknown keywords', async ({ harness, page }) => {
    await harness.mount(FIXTURE);

    const result = await page.evaluate(() => {
      const { resolveScrollSource } = window.e2e.fizban;
      const subject = document.getElementById('subject');

      return {
        implicit: resolveScrollSource() === window,
        root: resolveScrollSource('root', subject) === window,
        self: resolveScrollSource('self', subject) === subject,
        selfWithoutElement: resolveScrollSource('self') === window,
        unknown: resolveScrollSource('unknown', subject) === window
      };
    });

    expect(result).toEqual({ implicit: true, root: true, self: true, selfWithoutElement: true, unknown: true });
  });

  test('resolves nearest to the closest scrollable ancestor', async ({ harness, page }) => {
    await harness.mount(FIXTURE);

    const result = await page.evaluate(() => {
      const { resolveScrollSource } = window.e2e.fizban;
      const idOf = source => source === window ? 'window' : source.id;

      return {
        subject: idOf(resolveScrollSource('nearest', document.getElementById('subject'))),
        xSubject: idOf(resolveScrollSource('nearest', document.getElementById('x-subject'))),
        orphan: idOf(resolveScrollSource('nearest', document.getElementById('orphan'))),
        noElement: idOf(resolveScrollSource('nearest'))
      };
    });

    expect(result).toEqual({ subject: 'auto', xSubject: 'scroll-x', orphan: 'window', noElement: 'window' });
  });

  test('resolves nearest to window when only the body is scrollable', async ({ harness, page }) => {
    await harness.mount(`<div id="subject"></div>`, 'body { overflow: auto; }');

    const isWindow = await page.evaluate(() => (
      window.e2e.fizban.resolveScrollSource('nearest', document.getElementById('subject')) === window
    ));

    expect(isWindow).toBe(true);
  });

  test('a nearest source drives scenes like native scroll(nearest)', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(`
      <div id="scroller" style="height: 300px; overflow: auto">
        <div style="height: 1500px">
          <div id="subject" style="height: 50px"></div>
        </div>
      </div>`);

    await page.evaluate(() => {
      const { e2e } = window;
      const root = e2e.fizban.resolveScrollSource('nearest', document.getElementById('subject'));

      e2e.create({ root, scenes: [{ start: '20%', end: '80%', effect: e2e.recorder('nearest') }] }).start();
      e2e.addNativeReference('nearest', new ScrollTimeline({ source: root }), { rangeStart: '20%', rangeEnd: '80%' });
    });

    expectNativeParity(await harness.sample({
      positions: positionsUpTo(1200, 12),
      names: ['nearest'],
      target: '#scroller'
    }));
  });
});

test.describe('dynamic scroll offsets', () => {
  test('recomputes percentage offsets and re-applies progress when content resizes', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ observeContentResize: true, scenes: [{ start: 0, end: '50%', effect: e2e.recorder('observed') }] }).start();
      e2e.create({ scenes: [{ start: 0, end: '50%', effect: e2e.recorder('static') }] }).start();
    });

    await harness.scrollTo({ y: 600 });
    expect(await harness.progress('observed')).toBe(0.5);

    await page.evaluate(() => { document.getElementById('content').style.height = '4200px'; });

    await expect.poll(() => harness.last('observed')).toMatchObject({ end: 1800, progress: 600 / 1800 });
    expect(await harness.last('static'), 'not observed, keeps stale range').toMatchObject({ end: 1200, progress: 0.5 });
  });

  test('recomputes viewport-relative offsets when the window resizes', async ({ harness, page }) => {
    await harness.mount(TALL_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ observeViewportResize: true, scenes: [{ start: 0, end: '100vh', effect: e2e.recorder('scene') }] }).start();
    });

    await harness.scrollTo({ y: 300 });
    expect(await harness.progress('scene')).toBe(0.5);

    await page.setViewportSize({ width: 800, height: 400 });

    await expect.poll(() => harness.last('scene')).toMatchObject({ end: 400, progress: 0.75 });
  });

  test('recomputes offsets when an element root resizes', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" style="height: 400px; overflow: auto">
        <div style="height: 2400px"></div>
      </div>`);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        root: document.getElementById('scroller'),
        observeViewportResize: true,
        scenes: [{ start: 0, end: '50%', effect: e2e.recorder('scene') }]
      }).start();
    });

    await harness.scrollTo({ y: 500, target: '#scroller' });
    expect(await harness.progress('scene')).toBe(0.5);

    await page.evaluate(() => { document.getElementById('scroller').style.height = '1400px'; });

    await expect.poll(() => harness.last('scene')).toMatchObject({ end: 500, progress: 1 });
  });
});
