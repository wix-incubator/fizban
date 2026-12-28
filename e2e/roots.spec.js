import { test, expect } from './harness.js';

test.describe('scroll roots and axes', () => {
  test('tracks scrollTop of an element root', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" style="height: 400px; overflow: auto">
        <div style="height: 2400px"></div>
      </div>
      <div style="height: 3000px"></div>`);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        root: document.getElementById('scroller'),
        scenes: [{ start: 0, end: 2000, effect: e2e.recorder('scene') }]
      }).start();
    });

    await harness.scrollTo({ y: 500, target: '#scroller' });
    expect(await harness.progress('scene')).toBe(0.25);

    const callsBefore = (await harness.calls('scene')).length;
    await harness.scrollTo({ y: 1500 });
    expect((await harness.calls('scene')).length, 'window scroll is ignored for element roots').toBe(callsBefore);
  });

  test('tracks scrollX of the window when horizontal', async ({ harness, page }) => {
    await harness.mount('<div style="width: 4000px; height: 100px"></div>');
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        horizontal: true,
        scenes: [{ start: 1000, end: 2000, effect: e2e.recorder('scene') }]
      }).start();
    });

    await harness.scrollTo({ x: 1500 });
    expect(await harness.progress('scene')).toBe(0.5);
  });

  test('tracks scrollLeft of an element root when horizontal', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" style="width: 500px; overflow-x: auto">
        <div style="width: 3000px; height: 50px"></div>
      </div>`);
    await page.evaluate(() => {
      const { e2e } = window;
      e2e.create({
        root: document.getElementById('scroller'),
        horizontal: true,
        scenes: [{ start: 0, end: 2500, effect: e2e.recorder('scene') }]
      }).start();
    });

    await harness.scrollTo({ x: 625, target: '#scroller' });
    expect(await harness.progress('scene')).toBe(0.25);

    await harness.scrollTo({ x: 2500, target: '#scroller' });
    expect(await harness.progress('scene')).toBe(1);
  });

  test('reports the logical position of an RTL element root when horizontal', async ({ harness, page }) => {
    await harness.mount(`
      <div id="scroller" dir="rtl" style="width: 500px; overflow-x: auto">
        <div style="width: 3000px; height: 50px"></div>
      </div>`);
    await page.evaluate(() => {
      const { e2e } = window;
      window.scroller = e2e.create({
        root: document.getElementById('scroller'),
        horizontal: true,
        velocityActive: true,
        clampToScrollRange: true,
        scenes: [{ start: 0, end: 2500, effect: e2e.recorder('scene') }]
      });
      window.scroller.start();
    });

    await harness.scrollTo({ x: -625, target: '#scroller' });
    expect(await harness.scrollPosition({ target: '#scroller', horizontal: true })).toBe(-625);
    expect(await harness.last('scene')).toMatchObject({ progress: 0.25 });
    expect((await harness.last('scene')).velocity).toBeGreaterThan(0);

    await harness.scrollTo({ x: -2500, target: '#scroller' });
    expect(await harness.progress('scene')).toBe(1);
    expect(await page.evaluate(() => window.scroller.progress.p)).toBe(2500);
  });

  test('instances on different roots update independently', async ({ harness, page }) => {
    await harness.mount(`
      <div id="a" style="height: 200px; overflow: auto"><div style="height: 1200px"></div></div>
      <div id="b" style="height: 200px; overflow: auto"><div style="height: 1200px"></div></div>`);
    await page.evaluate(() => {
      const { e2e } = window;
      ['a', 'b'].forEach(id => {
        e2e.create({
          root: document.getElementById(id),
          scenes: [{ start: 0, end: 1000, effect: e2e.recorder(id) }]
        }).start();
      });
    });

    await harness.scrollTo({ y: 300, target: '#a' });
    await harness.scrollTo({ y: 800, target: '#b' });

    expect(await harness.progress('a')).toBe(0.3);
    expect(await harness.progress('b')).toBe(0.8);
  });
});
