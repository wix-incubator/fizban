import test from 'ava';
import './mocks.js';
import { Scroll } from '../src/Scroll.js';

const wait = ms => new Promise(resolve => globalThis.setTimeout(resolve, ms));

function createElementRoot ({ children = [], scrollHeight = 1100, clientHeight = 100 } = {}) {
  const listeners = new Set();

  return {
    nodeType: 1,
    scrollTop: 0,
    scrollLeft: 0,
    clientHeight,
    scrollHeight,
    clientWidth: 100,
    scrollWidth: 100,
    children,
    get firstElementChild () {
      return this.children[0] || null;
    },
    style: { fontSize: '16px' },
    listeners,
    addEventListener (type, listener) {
      listeners.add(listener);
    },
    removeEventListener (type, listener) {
      listeners.delete(listener);
    },
    scrollTo (x, y) {
      this.scrollLeft = x;
      this.scrollTop = y;
      listeners.forEach(listener => listener());
    }
  };
}

test.beforeEach(() => {
  window.scrollX = 0;
  window.scrollY = 0;
  window.intersections.length = 0;
  window.intersectionObservers.length = 0;
  window.mutationObservers.length = 0;
  window.resizeObservers.length = 0;
  window.animationFrameHandlers.length = 0;
  window.intersectionEntries.length = 0;
  window.eventListeners.scroll.clear();
  window.eventListeners.resize.clear();
});

/*
 * Live scenes
 */

test.serial('addScenes :: runs a scene added to a running instance at the current position', t => {
  const calls = [];
  const scroll = new Scroll({
    root: window,
    velocityActive: true,
    scenes: [{ effect () {}, start: 0, duration: 1000 }]
  });

  scroll.start();
  window.scrollTo(0, 300);
  window.executeAnimationFrame();

  const scene = { effect (s, p, v) { calls.push({ p, v }); }, start: 200, duration: 200 };
  scroll.addScenes([scene]);

  t.deepEqual(calls, [{ p: 0.5, v: 0 }]);

  window.scrollTo(0, 350);
  window.executeAnimationFrame();

  t.is(calls.length, 2);
  t.is(calls[1].p, 0.75);
  t.true(calls[1].v > 0);
  scroll.destroy();
});

test.serial('addScenes :: resolves the new scenes with the cached measurements', t => {
  const docEl = window.document.documentElement;
  const origScrollHeight = docEl.scrollHeight;
  const origClientHeight = docEl.clientHeight;
  let scrollHeightReads = 0;
  docEl.clientHeight = 100;
  Object.defineProperty(docEl, 'scrollHeight', {
    configurable: true,
    get () {
      scrollHeightReads++;
      return 1100;
    }
  });

  let progress;
  const scroll = new Scroll({ root: window, scenes: [] });
  scroll.start();
  window.scrollTo(0, 500);
  window.executeAnimationFrame();
  const readsOnStart = scrollHeightReads;

  scroll.addScenes([{ effect (s, p) { progress = p; }, start: '25%', end: '75%' }]);

  t.is(scrollHeightReads, readsOnStart);
  t.is(progress, 0.5);

  scroll.destroy();
  Object.defineProperty(docEl, 'scrollHeight', { configurable: true, enumerable: true, writable: true, value: origScrollHeight });
  docEl.clientHeight = origClientHeight;
});

test.serial('addScenes :: before start, only adds to config.scenes', t => {
  let progress;
  const initial = [{ effect () {}, start: 0, duration: 100 }];
  const scroll = new Scroll({ root: window, scenes: initial });
  const scene = { effect (s, p) { progress = p; }, start: 0, duration: 100 };

  scroll.addScenes([scene]);

  t.is(progress, undefined);
  t.deepEqual(scroll.config.scenes, [initial[0], scene]);
  t.is(initial.length, 1);

  window.scrollY = 50;
  scroll.start();
  t.is(progress, 0.5);
  scroll.destroy();
});

test.serial('addScenes :: ignores a scene that was already added', t => {
  let calls = 0;
  const scene = { effect () { calls++; }, start: 0, duration: 100 };
  const scroll = new Scroll({ root: window, scenes: [scene] });

  scroll.start();
  calls = 0;
  scroll.addScenes([scene]);

  t.is(calls, 0);
  t.deepEqual(scroll.config.scenes, [scene]);
  window.scrollTo(0, 50);
  window.executeAnimationFrame();
  t.is(calls, 1);

  // the effect is rebuilt from config.scenes
  scroll.pause();
  scroll.start();
  calls = 0;
  window.scrollTo(0, 60);
  window.executeAnimationFrame();
  t.is(calls, 1);
  scroll.destroy();
});

test.serial('removeScenes :: stops and destroys removed scenes, and keeps the caller\'s array', t => {
  const calls = { a: 0, b: 0 };
  let destroyed = 0;
  const a = { effect () { calls.a++; }, start: 0, duration: 1000 };
  const b = { effect () { calls.b++; }, start: 0, duration: 1000, destroy () { destroyed++; } };
  const scenes = [a, b];
  const scroll = new Scroll({ root: window, scenes });

  scroll.start();
  scroll.removeScenes([b]);

  t.is(destroyed, 1);
  t.deepEqual(scroll.config.scenes, [a]);
  t.deepEqual(scenes, [a, b]);

  window.scrollTo(0, 300);
  window.executeAnimationFrame();
  t.is(calls.a, 2);
  t.is(calls.b, 1);

  scroll.destroy();
  t.is(destroyed, 1);
});

test.serial('removeScenes :: unobserves the viewport entry of an element without scenes left', t => {
  const viewSource = {};
  const a = { effect () {}, start: 0, duration: 100, viewSource };
  const b = { effect () {}, start: 0, duration: 200, viewSource };
  const scroll = new Scroll({ root: window, scenes: [a, b] });

  scroll.start();
  const [observer] = window.intersectionObservers;
  t.true(observer.observed.has(viewSource));

  scroll.removeScenes([a]);
  t.true(observer.observed.has(viewSource));

  scroll.removeScenes([b]);
  t.false(observer.observed.has(viewSource));
  scroll.destroy();
});

test.serial('viewport :: no observer without scenes that have a viewSource, and one once such a scene is added', t => {
  const scroll = new Scroll({ root: window, scenes: [{ effect () {}, start: 0, duration: 100 }] });

  scroll.start();
  t.is(window.intersectionObservers.length, 0);

  const viewSource = {};
  scroll.addScenes([{ effect () {}, start: 0, duration: 100, viewSource }]);

  t.is(window.intersectionObservers.length, 1);
  t.true(window.intersectionObservers[0].observed.has(viewSource));
  scroll.destroy();
});

test.serial('viewport :: disables a view-timeline scene after it was re-resolved', async t => {
  const viewSource = { offsetHeight: 100, offsetTop: 500, offsetParent: { offsetTop: 0 } };
  let calls = 0;
  const scroll = new Scroll({
    root: window,
    observeSourcesResize: true,
    scenes: [{ effect () { calls++; }, duration: 'cover', viewSource }]
  });

  scroll.start();
  window.resizeObservers[0].trigger([{ target: viewSource }]);

  calls = 0;
  window.intersectionEntries.push({ isIntersecting: false, target: viewSource });
  window.scrollTo(0, 500);
  window.executeAnimationFrame();

  t.is(calls, 0);
  scroll.destroy();
});

test.serial('addScenes :: joins a view-timeline scene to its group and observes its source once', t => {
  const viewSource = { offsetHeight: 100, offsetTop: 500, offsetParent: { offsetTop: 0 } };
  const progress = {};
  const scroll = new Scroll({
    root: window,
    observeSourcesResize: true,
    observeViewportEntry: false,
    scenes: [{ effect (s, p) { progress.a = p; }, duration: 'cover', viewSource, groupId: 'g' }] // 450 -> 600
  });

  scroll.start();
  const [rangesObserver] = window.resizeObservers;
  t.deepEqual([...rangesObserver.observed], [viewSource]);

  window.scrollTo(0, 525);
  window.executeAnimationFrame();

  const b = { effect (s, p) { progress.b = p; }, start: { name: 'contain', offset: 0 }, end: { name: 'contain', offset: 100 }, viewSource, groupId: 'g' }; // 500 -> 550
  scroll.addScenes([b]);

  t.is(progress.a, 0.5);
  t.is(progress.b, 0.5);
  t.deepEqual([...rangesObserver.observed], [viewSource]);

  // the source moves down by 100: both scenes of the group are re-resolved
  viewSource.offsetTop = 600;
  rangesObserver.trigger([{ target: viewSource }]);
  window.scrollTo(0, 625); // a: 550 -> 700, b: 600 -> 650
  window.executeAnimationFrame();

  t.is(progress.a, 0.5);
  t.is(progress.b, 0.5);

  scroll.removeScenes(scroll.config.scenes);
  t.is(rangesObserver.observed.size, 0);
  scroll.destroy();
});

test.serial('removeScenes :: keeps the remaining scenes of a group aligned with their sources', async t => {
  const viewSource = { offsetHeight: 100, offsetTop: 500, offsetParent: { offsetTop: 0 } };
  const progress = {};
  const effect = name => (s, p) => { progress[name] = p; };
  const a = { effect: effect('a'), duration: 'cover', viewSource, groupId: 'g' }; // 450 -> 600
  const b = { effect: effect('b'), duration: 'contain', viewSource, groupId: 'g' }; // 500 -> 550
  const c = { effect: effect('c'), duration: 'entry', viewSource, groupId: 'g' }; // 450 -> 500
  const scroll = new Scroll({
    root: window,
    observeViewportEntry: false,
    observeViewportResize: true,
    scenes: [a, b, c]
  });

  scroll.start();
  scroll.removeScenes([b]);

  viewSource.offsetTop = 400;
  window.eventListeners.resize.forEach(listener => listener());
  await wait(130);

  window.scrollTo(0, 425); // a: 350 -> 500, c: 350 -> 400
  window.executeAnimationFrame();

  t.is(progress.a, 0.5);
  t.is(progress.c, 1);
  scroll.destroy();
});

/*
 * refresh() and content observation
 */

test.serial('refresh :: re-measures the scroll range and re-applies progress without observers', t => {
  const docEl = window.document.documentElement;
  const orig = { clientHeight: docEl.clientHeight, scrollHeight: docEl.scrollHeight };
  docEl.clientHeight = 100;
  docEl.scrollHeight = 1100; // maxScroll = 1000

  let progress;
  const scroll = new Scroll({
    root: window,
    scenes: [{ effect (s, p) { progress = p; }, start: '50%', end: '100%' }]
  });

  scroll.start();
  window.scrollTo(0, 750);
  window.executeAnimationFrame();
  t.is(progress, 0.5);
  t.is(window.resizeObservers.length, 0);

  docEl.scrollHeight = 900; // maxScroll = 800: 400 -> 800
  scroll.refresh();

  t.is(progress, 0.875);

  scroll.destroy();
  Object.assign(docEl, orig);
});

test.serial('refresh :: is a no-op before start', t => {
  const scroll = new Scroll({ root: window, scenes: [] });

  t.notThrows(() => scroll.refresh());
});

test.serial('observeContentResize :: observes every child of an element root, including added ones', async t => {
  const first = { nodeType: 1 };
  const second = { nodeType: 1 };
  const root = createElementRoot({ children: [first, second] });
  const scroll = new Scroll({
    root,
    observeContentResize: true,
    observeViewportEntry: false,
    scenes: [{ effect () {}, start: '50%', end: '100%' }]
  });

  scroll.start();

  const contentObserver = window.resizeObservers.find(observer => observer.observed.has(first));
  t.truthy(contentObserver);
  t.true(contentObserver.observed.has(second));

  const [mutationObserver] = window.mutationObservers;
  t.is(mutationObserver.targets[0].target, root);
  t.deepEqual(mutationObserver.targets[0].options, { childList: true });

  const third = { nodeType: 1 };
  const text = { nodeType: 3 };
  mutationObserver.trigger([{ addedNodes: [third, text], removedNodes: [first] }]);

  t.true(contentObserver.observed.has(third));
  t.false(contentObserver.observed.has(text));
  t.false(contentObserver.observed.has(first));

  scroll.destroy();
  t.true(mutationObserver.disconnected);
  t.true(contentObserver.disconnected);
});

test.serial('observeContentResize :: a removed child refreshes the scroll range', async t => {
  const child = { nodeType: 1 };
  const root = createElementRoot({ children: [child] });
  let progress;
  const scroll = new Scroll({
    root,
    observeContentResize: true,
    observeViewportEntry: false,
    scenes: [{ effect (s, p) { progress = p; }, start: '50%', end: '100%' }]
  });

  scroll.start();
  root.scrollTo(0, 750);
  window.executeAnimationFrame();
  t.is(progress, 0.5);

  root.scrollHeight = 900; // maxScroll = 800: 400 -> 800
  window.mutationObservers[0].trigger([{ addedNodes: [], removedNodes: [child] }]);
  await wait(130);

  t.is(progress, 0.875);
  scroll.destroy();
});

test.serial('observeContentResize :: observes only a given content root of an element root', t => {
  const first = { nodeType: 1 };
  const second = { nodeType: 1 };
  const root = createElementRoot({ children: [first, second] });
  const scroll = new Scroll({
    root,
    contentRoot: second,
    observeContentResize: true,
    observeViewportEntry: false,
    scenes: [{ effect () {}, start: '50%', end: '100%' }]
  });

  scroll.start();

  const contentObserver = window.resizeObservers.find(observer => observer.observed.has(second));
  t.deepEqual([...contentObserver.observed], [second]);
  t.is(window.mutationObservers.length, 0);
  scroll.destroy();
});

test.serial('observeContentResize :: starts observing once a dynamic scene is added', t => {
  const scroll = new Scroll({
    root: window,
    observeContentResize: true,
    observeViewportEntry: false,
    scenes: [{ effect () {}, start: 0, end: 100 }]
  });

  scroll.start();
  t.is(window.resizeObservers.length, 0);

  scroll.addScenes([{ effect () {}, start: '50%', end: '100%' }]);
  t.is(window.resizeObservers.length, 1);

  scroll.addScenes([{ effect () {}, start: '10%', end: '20%' }]);
  t.is(window.resizeObservers.length, 1);
  scroll.destroy();
});

/*
 * RTL
 */

test.serial('horizontal :: progress is the logical position on an RTL element root', t => {
  const root = createElementRoot();
  root.clientWidth = 100;
  root.scrollWidth = 1100;
  root.style.direction = 'rtl';
  const calls = [];
  const scroll = new Scroll({
    root,
    horizontal: true,
    velocityActive: true,
    clampToScrollRange: true,
    observeViewportEntry: false,
    scenes: [{ effect (s, p, v) { calls.push({ p, v }); }, start: 0, end: 1000 }]
  });

  scroll.start();
  t.deepEqual(scroll.progress, { p: 0, prevP: 0, vp: 0 });

  root.scrollTo(-250, 0);
  window.executeAnimationFrame();
  t.is(scroll.progress.p, 250);
  t.is(calls.at(-1).p, 0.25);
  t.true(calls.at(-1).v > 0);

  root.scrollTo(-100, 0);
  window.executeAnimationFrame();
  t.is(calls.at(-1).p, 0.1);
  t.true(calls.at(-1).v < 0);

  // an elastic overscroll past the start edge is positive, and is clamped
  root.scrollTo(20, 0);
  window.executeAnimationFrame();
  t.is(scroll.progress.p, 0);

  scroll.resetProgress({ x: -400 });
  t.is(root.scrollLeft, -400);
  t.is(scroll.progress.p, 400);
  scroll.destroy();
});

test.serial('horizontal :: reads the direction of the document root for the window', t => {
  const docEl = window.document.documentElement;
  docEl.style.direction = 'rtl';
  const scroll = new Scroll({ root: window, horizontal: true, scenes: [] });

  window.scrollX = -120;
  scroll.start();
  t.is(scroll.progress.p, 120);

  docEl.style.direction = 'ltr';
  scroll.refresh();
  window.scrollTo(120, 0);
  scroll.measure();
  t.is(scroll.progress.p, 120);

  scroll.destroy();
  delete docEl.style.direction;
  window.scrollX = 0;
});

test.serial('vertical :: the direction is not read and does not change progress', t => {
  const root = createElementRoot();
  let reads = 0;
  Object.defineProperty(root.style, 'direction', {
    configurable: true,
    get () {
      reads++;
      return 'rtl';
    }
  });
  const scroll = new Scroll({ root, observeViewportEntry: false, scenes: [] });

  root.scrollTop = 300;
  scroll.start();

  t.is(scroll.progress.p, 300);
  t.is(reads, 0);
  scroll.destroy();
});

test.serial('clampToScrollRange :: a refresh re-measures a position clamped to the previous range', async t => {
  const docEl = window.document.documentElement;
  const orig = { clientHeight: docEl.clientHeight, scrollHeight: docEl.scrollHeight };
  docEl.clientHeight = 100;
  docEl.scrollHeight = 1100; // maxScroll = 1000

  const calls = [];
  const scroll = new Scroll({
    root: window,
    velocityActive: true,
    clampToScrollRange: true,
    observeContentResize: true,
    observeViewportEntry: false,
    scenes: [{ effect (s, p, v) { calls.push({ p, v }); }, start: 1000, end: 2000 }]
  });

  scroll.start();

  // content grows to maxScroll = 2000, and the page scrolls past 1000 before the debounced refresh
  docEl.scrollHeight = 2100;
  window.scrollTo(0, 1500);
  window.executeAnimationFrame();
  t.is(scroll.progress.p, 1000);
  t.is(calls.at(-1).p, 0);

  window.resizeObservers.at(-1).trigger([]);
  await wait(130);

  t.is(scroll.progress.p, 1500);
  t.deepEqual(calls.at(-1), { p: 0.5, v: 0 });

  scroll.destroy();
  Object.assign(docEl, orig);
});
