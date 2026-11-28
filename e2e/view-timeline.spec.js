import { test, expect, requireNativeTimelines, expectNativeParity, positionsUpTo } from './harness.js';

const RANGE_NAMES = ['entry', 'exit', 'contain', 'cover', 'entry-crossing', 'exit-crossing'];

/*
 * #small is shorter than the 600px viewport and #tall is taller, so `contain` runs in both directions.
 * Page height is 4200px, so maxScroll is 3600px.
 */
const VIEW_PAGE = `
  <div id="before" style="height: 1200px"></div>
  <div id="small" style="height: 300px"></div>
  <div style="height: 600px"></div>
  <div id="tall" style="height: 900px"></div>
  <div style="height: 1200px"></div>`;

const STICKY_CSS = '#sticky { position: sticky; top: 0; height: 200px; }';

function stickyPage (wrapperStyle) {
  return `
    <div style="height: 600px"></div>
    <div id="wrapper" style="height: 1500px; ${wrapperStyle}">
      <div style="height: 300px"></div>
      <div id="sticky"></div>
    </div>
    <div style="height: 1500px"></div>`;
}

function namedRangeCases (subject) {
  return RANGE_NAMES.map(name => ({
    name: `${name} of ${subject}`,
    subject,
    scene: { duration: name },
    native: { rangeStart: `${name} 0%`, rangeEnd: `${name} 100%` }
  }));
}

/**
 * Create one fizban scene and one native ViewTimeline animation per case.
 *
 * @param {import('@playwright/test').Page} page
 * @param {Array<{name: string, subject: string, scene: object, native: object}>} cases
 * @param {{root?: string, horizontal?: boolean}} [options]
 */
function setupViewParity (page, cases, { root, horizontal = false } = {}) {
  return page.evaluate(([cases, root, horizontal]) => {
    const { e2e } = window;

    e2e.create({
      root: root ? document.querySelector(root) : undefined,
      horizontal,
      observeViewportEntry: false,
      scenes: cases.map(({ name, subject, scene }) => ({
        ...scene,
        viewSource: document.querySelector(subject),
        effect: e2e.recorder(name)
      }))
    }).start();

    cases.forEach(({ name, subject, native }) => {
      const timeline = new ViewTimeline({ subject: document.querySelector(subject), axis: horizontal ? 'x' : 'y' });
      e2e.addNativeReference(name, timeline, native);
    });
  }, [cases, root, horizontal]);
}

test.describe('view timeline ranges', () => {
  test('named ranges as duration match native ViewTimeline progress', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(VIEW_PAGE);

    const cases = [...namedRangeCases('#small'), ...namedRangeCases('#tall')];
    await setupViewParity(page, cases);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(3600, 48), names: cases.map(({ name }) => name) }));
  });

  test('start/end range offsets with add match native ViewTimeline progress', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(VIEW_PAGE);

    const cases = [
      {
        name: 'entry 50% to exit 50%',
        subject: '#small',
        scene: { start: { name: 'entry', offset: 50 }, end: { name: 'exit', offset: 50 } },
        native: { rangeStart: 'entry 50%', rangeEnd: 'exit 50%' }
      },
      {
        name: 'contain 25% to contain 75%',
        subject: '#tall',
        scene: { start: { name: 'contain', offset: 25 }, end: { name: 'contain', offset: 75 } },
        native: { rangeStart: 'contain 25%', rangeEnd: 'contain 75%' }
      },
      {
        name: 'cover with px and vh add',
        subject: '#small',
        scene: { start: { name: 'cover', offset: 0, add: '100px' }, end: { name: 'cover', offset: 100, add: '-10vh' } },
        native: { rangeStart: 'cover calc(0% + 100px)', rangeEnd: 'cover calc(100% - 10vh)' }
      },
      {
        name: 'entry with calc() add',
        subject: '#tall',
        scene: { start: { name: 'entry', offset: 0, add: 'calc(10vh + 20px)' }, end: { name: 'exit', offset: 100 } },
        native: { rangeStart: 'entry calc(0% + 10vh + 20px)', rangeEnd: 'exit 100%' }
      },
      {
        name: 'range start with pixel duration',
        subject: '#small',
        scene: { start: { name: 'entry', offset: 0 }, duration: 450 },
        native: { rangeStart: 'entry 0%', rangeEnd: 'entry calc(0% + 450px)' }
      }
    ];
    await setupViewParity(page, cases);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(3600, 48), names: cases.map(({ name }) => name) }));
  });

  test('grouped scenes sharing a viewSource match native ViewTimeline progress', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(VIEW_PAGE);

    const cases = [
      { name: 'group entry', subject: '#small', scene: { groupId: 'small', duration: 'entry' }, native: { rangeStart: 'entry 0%', rangeEnd: 'entry 100%' } },
      {
        name: 'group exit',
        subject: '#small',
        scene: { groupId: 'small', start: { name: 'exit', offset: 0 }, end: { name: 'exit', offset: 100 } },
        native: { rangeStart: 'exit 0%', rangeEnd: 'exit 100%' }
      }
    ];
    await setupViewParity(page, cases);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(3600, 48), names: cases.map(({ name }) => name) }));
  });

  test('measures subjects nested in positioned ancestors', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(`
      <div style="height: 1000px"></div>
      <section style="position: relative; padding-top: 150px; height: 800px">
        <article style="position: relative; top: 40px; padding-top: 60px">
          <div id="nested" style="height: 250px"></div>
        </article>
      </section>
      <div style="height: 1500px"></div>`);

    const cases = namedRangeCases('#nested');
    await setupViewParity(page, cases);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(2700, 36), names: cases.map(({ name }) => name) }));
  });

  test('horizontal element root matches native ViewTimeline progress', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(`
      <div id="scroller" style="position: relative; width: 600px; height: 120px; overflow-x: auto; overflow-y: hidden">
        <div style="position: relative; width: 3000px; height: 100px">
          <div id="narrow" style="position: absolute; left: 1200px; width: 250px; height: 50px"></div>
          <div id="wide" style="position: absolute; left: 1800px; width: 800px; height: 50px"></div>
        </div>
      </div>`);

    const cases = [...namedRangeCases('#narrow'), ...namedRangeCases('#wide')];
    await setupViewParity(page, cases, { root: '#scroller', horizontal: true });

    expectNativeParity(await harness.sample({
      positions: positionsUpTo(2400, 32),
      names: cases.map(({ name }) => name),
      target: '#scroller',
      horizontal: true
    }));
  });

  test('extends ranges over the stuck interval of a sticky subject', async ({ harness, page }) => {
    await requireNativeTimelines(harness);
    await harness.mount(stickyPage('position: relative'), STICKY_CSS);

    const cases = ['entry', 'contain', 'cover'].map(name => stickyRangeCase(name));
    await setupViewParity(page, cases);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(2400, 48), names: cases.map(({ name }) => name) }));
  });
});

function stickyRangeCase (name) {
  return {
    name,
    subject: '#sticky',
    scene: { start: { name, offset: 0 }, end: { name, offset: 100 } },
    native: { rangeStart: `${name} 0%`, rangeEnd: `${name} 100%` }
  };
}

/*
 * Known bugs: these are expected to fail until fixed, at which point Playwright reports them as unexpectedly passing.
 */
test.describe('known issues', () => {
  test('exit range of a sticky subject starts after it unsticks', async ({ harness, page }) => {
    test.fail(true, 'a stuck interval starting exactly at the range start is treated as inside the range, not before it');
    await requireNativeTimelines(harness);
    await harness.mount(stickyPage('position: relative'), STICKY_CSS);

    await setupViewParity(page, [stickyRangeCase('exit')]);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(2400, 48), names: ['exit'] }));
  });

  test('progress stays within [0, 1] for a sticky subject with a named range duration', async ({ harness, page }) => {
    test.fail(true, 'duration is computed before the stuck interval is added to start/end in getTransformedSceneGroup');
    await harness.mount(stickyPage('position: relative'), STICKY_CSS);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        observeViewportEntry: false,
        scenes: [{ viewSource: document.getElementById('sticky'), duration: 'contain', effect: e2e.recorder('contain') }]
      }).start();
    });

    for (const y of positionsUpTo(2400, 24)) {
      await harness.scrollTo({ y });
      const progress = await harness.progress('contain');
      expect(progress, `progress @ ${y}px`).toBeGreaterThanOrEqual(0);
      expect(progress, `progress @ ${y}px`).toBeLessThanOrEqual(1);
    }
  });

  test('stuck interval is bounded by the sticky subject\'s parent when it is not positioned', async ({ harness, page }) => {
    test.fail(true, 'the stuck interval is measured against offsetParent instead of the sticky containing block');
    await requireNativeTimelines(harness);
    await harness.mount(stickyPage(''), STICKY_CSS);

    await setupViewParity(page, [stickyRangeCase('cover')]);

    expectNativeParity(await harness.sample({ positions: positionsUpTo(2400, 24), names: ['cover'] }));
  });

  for (const form of ['named range duration', 'start/end range offsets']) {
    test(`progress uses the recomputed range length after a viewSource resize (${form})`, async ({ harness, page }) => {
      test.fail(true, 'recomputing a transformed scene keeps its previously resolved numeric duration');
      await harness.mount(VIEW_PAGE);
      await page.evaluate(form => {
        const { e2e } = window;
        const range = form === 'named range duration'
          ? { duration: 'cover' }
          : { start: { name: 'cover', offset: 0 }, end: { name: 'cover', offset: 100 } };

        e2e.create({
          observeViewportEntry: false,
          observeSourcesResize: true,
          scenes: [{ ...range, viewSource: document.getElementById('small'), effect: e2e.recorder('scene') }]
        }).start();
      }, form);
      await harness.waitForDebounce();

      await page.evaluate(() => { document.getElementById('small').style.height = '500px'; });
      await harness.settle();
      await harness.scrollTo({ y: 1000 });

      expect(await harness.last('scene')).toMatchObject({ start: 600, end: 1700, duration: 1100, progress: 400 / 1100 });
    });
  }

  test('progress uses the recomputed range length after a window resize', async ({ harness, page }) => {
    test.fail(true, 'recomputing a transformed scene keeps its previously resolved numeric duration');
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        observeViewportEntry: false,
        observeViewportResize: true,
        scenes: [{ viewSource: document.getElementById('small'), duration: 'cover', effect: e2e.recorder('scene') }]
      }).start();
    });
    await harness.scrollTo({ y: 1000 });

    await page.setViewportSize({ width: 800, height: 400 });

    await expect.poll(() => harness.last('scene'), { timeout: 2000 }).toMatchObject({ start: 800, end: 1500, progress: 200 / 700 });
  });

  test('destroy() cancels a pending debounced range refresh', async ({ harness, page }) => {
    test.fail(true, 'the debounced refresh scheduled by ResizeObserver\'s initial notification is not cleared on destroy');
    await harness.mount(VIEW_PAGE);
    const callsAfterDestroy = await page.evaluate(async () => {
      const { e2e } = window;
      const scroller = e2e.create({
        observeViewportEntry: false,
        observeContentResize: true,
        scenes: [{ viewSource: document.getElementById('small'), duration: 'cover', effect: e2e.recorder('scene') }]
      });
      scroller.start();
      await e2e.frames(2);
      scroller.destroy();
      return e2e.calls.scene.length;
    });

    await harness.waitForDebounce();

    expect((await harness.calls('scene')).length).toBe(callsAfterDestroy);
  });
});

test.describe('viewport entry observation', () => {
  const FAR_PAGE = `
    <div style="height: 3000px"></div>
    <div id="far" style="height: 200px"></div>
    <div style="height: 3000px"></div>`;

  test('skips scenes while their viewSource is outside the viewport', async ({ harness, page }) => {
    await harness.mount(FAR_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({ scenes: [{ viewSource: document.getElementById('far'), duration: 'cover', effect: e2e.recorder('far') }] }).start();
    });
    await harness.settle();
    const callsAtStart = (await harness.calls('far')).length;

    await harness.scrollTo({ y: 1000 });
    expect((await harness.calls('far')).length, 'no updates while out of view').toBe(callsAtStart);

    await harness.scrollTo({ y: 2600 });
    await harness.scrollTo({ y: 2800 });
    expect(await harness.last('far')).toMatchObject({ start: 2400, end: 3200, progress: 0.5 });

    await harness.scrollTo({ y: 4000 });
    const callsAfterLeaving = (await harness.calls('far')).length;
    await harness.scrollTo({ y: 4500 });
    expect((await harness.calls('far')).length, 'no updates after leaving view').toBe(callsAfterLeaving);
  });

  test('keeps scenes active when observeViewportEntry is false', async ({ harness, page }) => {
    await harness.mount(FAR_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        observeViewportEntry: false,
        scenes: [{ viewSource: document.getElementById('far'), duration: 'cover', effect: e2e.recorder('far') }]
      }).start();
    });
    await harness.settle();
    const callsAtStart = (await harness.calls('far')).length;

    await harness.scrollTo({ y: 1000 });
    expect((await harness.calls('far')).length).toBe(callsAtStart + 1);
  });

  test('viewportRootMargin extends the area in which scenes are active', async ({ harness, page }) => {
    await harness.mount(FAR_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      const viewSource = document.getElementById('far');
      e2e.create({ viewportRootMargin: '0px 0px 1000px 0px', scenes: [{ viewSource, duration: 'cover', effect: e2e.recorder('wide') }] }).start();
      e2e.create({ scenes: [{ viewSource, duration: 'cover', effect: e2e.recorder('default') }] }).start();
    });
    await harness.settle();

    await harness.scrollTo({ y: 1500 });
    const callsBefore = { wide: (await harness.calls('wide')).length, def: (await harness.calls('default')).length };
    await harness.scrollTo({ y: 1600 });

    expect((await harness.calls('wide')).length).toBe(callsBefore.wide + 1);
    expect((await harness.calls('default')).length).toBe(callsBefore.def);
  });
});

test.describe('dynamic view ranges', () => {
  test('recomputes ranges when the viewSource resizes with observeSourcesResize', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      const viewSource = document.getElementById('small');
      const options = { observeViewportEntry: false };
      e2e.create({ ...options, observeSourcesResize: true, scenes: [{ viewSource, duration: 'cover', effect: e2e.recorder('observed') }] }).start();
      e2e.create({ ...options, scenes: [{ viewSource, duration: 'cover', effect: e2e.recorder('static') }] }).start();
    });
    expect(await harness.last('observed')).toMatchObject({ start: 600, end: 1500 });

    await page.evaluate(() => { document.getElementById('small').style.height = '500px'; });
    await harness.settle();
    await harness.scrollTo({ y: 1000 });

    expect(await harness.last('observed')).toMatchObject({ start: 600, end: 1700 });
    expect(await harness.last('static'), 'not observed, keeps stale range').toMatchObject({ start: 600, end: 1500 });
  });

  test('recomputes ranges and re-runs effects when the window resizes with observeViewportResize', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        observeViewportEntry: false,
        observeViewportResize: true,
        scenes: [{ viewSource: document.getElementById('small'), duration: 'cover', effect: e2e.recorder('scene') }]
      }).start();
    });
    await harness.scrollTo({ y: 1000 });
    expect(await harness.last('scene')).toMatchObject({ start: 600, end: 1500, progress: 400 / 900 });

    await page.setViewportSize({ width: 800, height: 400 });

    await expect.poll(() => harness.last('scene')).toMatchObject({ start: 800, end: 1500 });
  });

  test('recomputes ranges and re-applies progress when content resizes with observeContentResize', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        observeViewportEntry: false,
        observeContentResize: true,
        scenes: [{ viewSource: document.getElementById('small'), duration: 'cover', effect: e2e.recorder('scene') }]
      }).start();
    });
    await harness.scrollTo({ y: 1000 });

    await page.evaluate(() => { document.getElementById('before').style.height = '1500px'; });

    await expect.poll(() => harness.last('scene')).toMatchObject({ start: 900, end: 1800, progress: 100 / 900 });
  });

  test('destroy() disconnects resize observation', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({
        observeViewportEntry: false,
        observeViewportResize: true,
        observeSourcesResize: true,
        observeContentResize: true,
        scenes: [{ viewSource: document.getElementById('small'), duration: 'cover', effect: e2e.recorder('scene') }]
      });
      window.scroller.start();
    });
    await harness.scrollTo({ y: 1000 });
    await harness.waitForDebounce();

    await page.evaluate(() => window.scroller.destroy());
    const callsAfterDestroy = (await harness.calls('scene')).length;

    await page.setViewportSize({ width: 800, height: 400 });
    await page.evaluate(() => {
      document.getElementById('small').style.height = '500px';
      document.getElementById('before').style.height = '1500px';
    });
    await harness.waitForDebounce();

    expect((await harness.calls('scene')).length).toBe(callsAfterDestroy);
  });
});
