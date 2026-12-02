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

  test('resolves a named end range with a pixel start', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        observeViewportEntry: false,
        scenes: [{ viewSource: document.getElementById('small'), start: 400, end: { name: 'exit', offset: 100 }, effect: e2e.recorder('scene') }]
      }).start();
    });
    await harness.scrollTo({ y: 950 });

    expect(await harness.last('scene')).toMatchObject({ start: 400, end: 1500, duration: 1100, progress: 0.5 });
  });

  test('resolves view ranges in a group mixed with pixel scenes', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      const viewSource = document.getElementById('small');
      e2e.create({
        observeViewportEntry: false,
        scenes: [
          { groupId: 'mixed', viewSource, duration: 'cover', effect: e2e.recorder('ranged') },
          { groupId: 'mixed', viewSource, start: 0, duration: 2000, effect: e2e.recorder('pixels') }
        ]
      }).start();
    });
    await harness.scrollTo({ y: 1000 });

    expect(await harness.last('ranged')).toMatchObject({ start: 600, end: 1500, progress: 400 / 900 });
    expect(await harness.last('pixels')).toMatchObject({ start: 0, end: 2000, progress: 0.5 });
  });

  test('resolves scroll offsets of scenes that use viewSource only for viewport entry', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    await page.evaluate(() => {
      const { e2e } = window;
      const viewSource = document.getElementById('small');
      e2e.create({
        observeViewportEntry: false,
        scenes: [
          { viewSource, start: '100vh', end: '200vh', effect: e2e.recorder('units') },
          { viewSource, start: 1800, effect: e2e.recorder('open-ended') }
        ]
      }).start();
    });
    await harness.scrollTo({ y: 900 });

    expect(await harness.last('units')).toMatchObject({ start: 600, end: 1200, progress: 0.5 });
    expect(await harness.last('open-ended')).toMatchObject({ start: 1800, end: 3600, duration: 1800 });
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

});

test.describe('sticky subjects', () => {
  const STICKY_RANGE_NAMES = ['entry', 'contain', 'exit', 'cover'];

  const stickyCases = [
    ...STICKY_RANGE_NAMES.map(name => ({
      name: `${name} as start/end`,
      subject: '#sticky',
      scene: { start: { name, offset: 0 }, end: { name, offset: 100 } },
      native: { rangeStart: `${name} 0%`, rangeEnd: `${name} 100%` }
    })),
    ...STICKY_RANGE_NAMES.map(name => ({
      name: `${name} as duration`,
      subject: '#sticky',
      scene: { duration: name },
      native: { rangeStart: `${name} 0%`, rangeEnd: `${name} 100%` }
    }))
  ];

  for (const [parent, wrapperStyle] of [['positioned', 'position: relative'], ['unpositioned', '']]) {
    test(`extends ranges over the stuck interval within a ${parent} parent`, async ({ harness, page }) => {
      await requireNativeTimelines(harness);
      await harness.mount(stickyPage(wrapperStyle), STICKY_CSS);

      await setupViewParity(page, stickyCases);

      expectNativeParity(await harness.sample({ positions: positionsUpTo(2400, 48), names: stickyCases.map(({ name }) => name) }));
    });
  }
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
  const COVER_FORMS = {
    'named range duration': { duration: 'cover' },
    'start/end range offsets': { start: { name: 'cover', offset: 0 }, end: { name: 'cover', offset: 100 } }
  };

  for (const [form, range] of Object.entries(COVER_FORMS)) {
    test(`recomputes ranges when the viewSource resizes with observeSourcesResize (${form})`, async ({ harness, page }) => {
      await harness.mount(VIEW_PAGE);
      await page.evaluate(range => {
        const { e2e } = window;
        const viewSource = document.getElementById('small');
        const options = { observeViewportEntry: false };
        e2e.create({ ...options, observeSourcesResize: true, scenes: [{ ...range, viewSource, effect: e2e.recorder('observed') }] }).start();
        e2e.create({ ...options, scenes: [{ ...range, viewSource, effect: e2e.recorder('static') }] }).start();
      }, range);
      expect(await harness.last('observed')).toMatchObject({ start: 600, end: 1500, duration: 900 });
      await harness.waitForDebounce();

      await page.evaluate(() => { document.getElementById('small').style.height = '500px'; });
      await harness.settle();
      await harness.scrollTo({ y: 1000 });

      expect(await harness.last('observed')).toMatchObject({ start: 600, end: 1700, duration: 1100, progress: 400 / 1100 });
      expect(await harness.last('static'), 'not observed, keeps stale range').toMatchObject({ start: 600, end: 1500, progress: 400 / 900 });
    });
  }

  test('recomputes ranges and re-applies progress when the window resizes with observeViewportResize', async ({ harness, page }) => {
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

    await expect.poll(() => harness.last('scene')).toMatchObject({ start: 800, end: 1500, duration: 700, progress: 200 / 700 });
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

  test('destroy() cancels a pending debounced range refresh', async ({ harness, page }) => {
    await harness.mount(VIEW_PAGE);
    const callsAfterDestroy = await page.evaluate(async () => {
      const { e2e } = window;
      const scroller = e2e.create({
        observeViewportEntry: false,
        observeContentResize: true,
        scenes: [{ viewSource: document.getElementById('small'), duration: 'cover', effect: e2e.recorder('scene') }]
      });
      scroller.start();
      // let ResizeObserver deliver its initial notification, which schedules a refresh 100ms later
      await e2e.frames(2);
      scroller.destroy();
      return e2e.calls.scene.length;
    });

    await harness.waitForDebounce();

    expect((await harness.calls('scene')).length).toBe(callsAfterDestroy);
  });
});
