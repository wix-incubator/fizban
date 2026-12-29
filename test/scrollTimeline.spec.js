import test from 'ava';
import './mocks.js';
import {
  resolveScrollSource,
  getScrollMetrics,
  transformScrollRangeToOffset,
  getIsDynamicScrollScene,
  getTransformedScrollScene
} from '../src/scrollTimeline.js';
import { getIsDocumentRoot } from '../src/utilities.js';

const METRICS = {
  viewportSize: 500,
  scrollSize: 1500,
  maxScroll: 1000
};

const OFFSET_CONTEXT = {
  viewportWidth: 800,
  viewportHeight: 600,
  rootFontSize: 16,
  fontSize: 20
};

test('resolveScrollSource :: default and root return window', t => {
  const el = {};
  t.is(resolveScrollSource(), window);
  t.is(resolveScrollSource('root', el), window);
});

test('resolveScrollSource :: self returns sourceElement or window fallback', t => {
  const el = { id: 'self-el' };
  t.is(resolveScrollSource('self', el), el);
  t.is(resolveScrollSource('self'), window);
});

test('resolveScrollSource :: nearest finds closest scrollable ancestor', t => {
  const grandParent = {
    style: { overflowY: 'auto' },
    parentElement: window.document.body
  };
  const parent = {
    style: { overflowY: 'visible', overflowX: 'visible' },
    parentElement: grandParent
  };
  const child = {
    style: {},
    parentElement: parent
  };

  t.is(resolveScrollSource('nearest', child), grandParent);
});

test('resolveScrollSource :: nearest matches scroll, overlay, overflowX, and shorthand overflow', t => {
  const scrollXParent = {
    style: { overflowX: 'scroll' },
    parentElement: window.document.body
  };
  const child1 = { parentElement: scrollXParent };
  t.is(resolveScrollSource('nearest', child1), scrollXParent);

  const overlayParent = {
    style: { 'overflow-y': 'overlay' },
    parentElement: window.document.body
  };
  const child2 = { parentElement: overlayParent };
  t.is(resolveScrollSource('nearest', child2), overlayParent);

  const shorthandParent = {
    style: { overflow: 'hidden auto' },
    parentElement: window.document.body
  };
  const child3 = { parentElement: shorthandParent };
  t.is(resolveScrollSource('nearest', child3), shorthandParent);
});

test('resolveScrollSource :: nearest falls back to window when no scrollable ancestor', t => {
  const parent = {
    style: { overflow: 'visible' },
    parentElement: window.document.body
  };
  const child = { parentElement: parent };

  t.is(resolveScrollSource('nearest', child), window);
  t.is(resolveScrollSource('nearest', { parentElement: null }), window);
});

test('getScrollMetrics :: window uses scrollingElement or documentElement', t => {
  const origScrollingElement = window.document.scrollingElement;
  window.document.scrollingElement = undefined;

  const docEl = window.document.documentElement;
  const orig = {
    clientWidth: docEl.clientWidth,
    clientHeight: docEl.clientHeight,
    scrollWidth: docEl.scrollWidth,
    scrollHeight: docEl.scrollHeight
  };

  docEl.clientWidth = 400;
  docEl.clientHeight = 200;
  docEl.scrollWidth = 1200;
  docEl.scrollHeight = 1000;

  t.deepEqual(getScrollMetrics(window, false), {
    viewportSize: 200,
    scrollSize: 1000,
    maxScroll: 800
  });
  t.deepEqual(getScrollMetrics(window, true), {
    viewportSize: 400,
    scrollSize: 1200,
    maxScroll: 800
  });

  window.document.scrollingElement = {
    clientHeight: 300,
    scrollHeight: 900,
    clientWidth: 400,
    scrollWidth: 400
  };
  t.deepEqual(getScrollMetrics(window, false), {
    viewportSize: 300,
    scrollSize: 900,
    maxScroll: 600
  });

  Object.assign(docEl, orig);
  window.document.scrollingElement = origScrollingElement;
});

test('getScrollMetrics :: element and non-negative maxScroll clamp', t => {
  const el = {
    clientHeight: 300,
    scrollHeight: 200,
    clientWidth: 250,
    scrollWidth: 650
  };

  t.deepEqual(getScrollMetrics(el, false), {
    viewportSize: 300,
    scrollSize: 200,
    maxScroll: 0
  });
  t.deepEqual(getScrollMetrics(el, true), {
    viewportSize: 250,
    scrollSize: 650,
    maxScroll: 400
  });
});

test('transformScrollRangeToOffset :: numbers and CSS unit strings', t => {
  t.is(transformScrollRangeToOffset(80, METRICS, OFFSET_CONTEXT), 80);
  t.is(transformScrollRangeToOffset('80px', METRICS, OFFSET_CONTEXT), 80);
  t.is(transformScrollRangeToOffset('15%', METRICS, OFFSET_CONTEXT), 150);
  t.is(transformScrollRangeToOffset('10vh', METRICS, OFFSET_CONTEXT), 60);
  t.is(transformScrollRangeToOffset('10dvh', METRICS, OFFSET_CONTEXT), 60);
  t.is(transformScrollRangeToOffset('10svh', METRICS, OFFSET_CONTEXT), 60);
  t.is(transformScrollRangeToOffset('10lvh', METRICS, OFFSET_CONTEXT), 60);
  t.is(transformScrollRangeToOffset('25vw', METRICS, OFFSET_CONTEXT), 200);
  t.is(transformScrollRangeToOffset('10vmin', METRICS, OFFSET_CONTEXT), 60);
  t.is(transformScrollRangeToOffset('10vmax', METRICS, OFFSET_CONTEXT), 80);
  t.is(transformScrollRangeToOffset('2rem', METRICS, OFFSET_CONTEXT), 32);
  t.is(transformScrollRangeToOffset('1.5em', METRICS, OFFSET_CONTEXT), 30);
});

test('transformScrollRangeToOffset :: calc expressions', t => {
  t.is(transformScrollRangeToOffset('calc(15% + 0.1px)', METRICS, OFFSET_CONTEXT), 150.1);
  t.is(transformScrollRangeToOffset('calc(10vh - 20px)', METRICS, OFFSET_CONTEXT), 40);
  t.is(transformScrollRangeToOffset('calc(2rem + 10% - 5px)', METRICS, OFFSET_CONTEXT), 127);
  t.is(transformScrollRangeToOffset('calc(10dvh + 1.5em)', METRICS, OFFSET_CONTEXT), 90);
  t.is(transformScrollRangeToOffset('calc(2 * (10px + 5px))', METRICS, OFFSET_CONTEXT), 30);
});

test('transformScrollRangeToOffset :: object specs ({ value, unit, offset, add })', t => {
  t.is(transformScrollRangeToOffset({ value: 80, unit: 'px' }, METRICS, OFFSET_CONTEXT), 80);
  t.is(transformScrollRangeToOffset({ value: 15, unit: '%' }, METRICS, OFFSET_CONTEXT), 150);
  t.is(transformScrollRangeToOffset({ value: 15, unit: 'percentage', add: '0.1px' }, METRICS, OFFSET_CONTEXT), 150.1);
  t.is(transformScrollRangeToOffset({ value: 10, unit: 'dvh', add: -5 }, METRICS, OFFSET_CONTEXT), 55);
  t.is(transformScrollRangeToOffset({ offset: 50, add: '25px' }, METRICS, OFFSET_CONTEXT), 525);
});

test('getTransformedScrollScene :: defaults and resize recomputation', t => {
  const omitted = getTransformedScrollScene({ effect() {} }, METRICS, OFFSET_CONTEXT);
  t.is(omitted.start, 0);
  t.is(omitted.end, 1000);
  t.is(omitted.duration, 1000);
  t.is(omitted.startRange, undefined);
  t.is(omitted.endRange, undefined);

  const shrunkMetrics = { viewportSize: 500, scrollSize: 1100, maxScroll: 600 };
  const recomputedOmitted = getTransformedScrollScene(omitted, shrunkMetrics, OFFSET_CONTEXT);
  t.is(recomputedOmitted.start, 0);
  t.is(recomputedOmitted.end, 600);
  t.is(recomputedOmitted.duration, 600);

  const thresholdScene = getTransformedScrollScene(
    { start: 'calc(20% + 0.1px)', duration: 0.01, effect() {} },
    METRICS,
    OFFSET_CONTEXT
  );
  t.is(thresholdScene.start, 200.1);
  t.is(+thresholdScene.end.toFixed(2), 200.11);
  t.is(thresholdScene.duration, 0.01);

  const recomputedThreshold = getTransformedScrollScene(thresholdScene, shrunkMetrics, OFFSET_CONTEXT);
  t.is(recomputedThreshold.start, 120.1);
  t.is(+recomputedThreshold.end.toFixed(2), 120.11);
  t.is(recomputedThreshold.duration, 0.01);
});

test('getIsDynamicScrollScene :: detects dynamic vs static scenes', t => {
  t.false(getIsDynamicScrollScene({ start: 0, duration: 500 }));
  t.false(getIsDynamicScrollScene({ start: '100px', end: '500px' }));
  t.false(getIsDynamicScrollScene({ start: { value: 100, unit: 'px' }, duration: 0.01 }));

  t.true(getIsDynamicScrollScene({ start: 0 }));
  t.true(getIsDynamicScrollScene({ start: '15%', duration: 0.01 }));
  t.true(getIsDynamicScrollScene({ start: 'calc(10vh + 0.1px)', duration: 0.01 }));
  t.true(getIsDynamicScrollScene({ start: '2rem', end: '500px' }));
  t.true(getIsDynamicScrollScene({ start: { value: 15, unit: 'percentage' }, duration: 0.01 }));
  t.true(getIsDynamicScrollScene({ start: { offset: 25 }, duration: 0.01 }));
});

test('getScrollMetrics :: the document root, body and scrolling element measure the window scroller', t => {
  const origScrollingElement = window.document.scrollingElement;
  const scrollingElement = { clientHeight: 300, scrollHeight: 900, clientWidth: 400, scrollWidth: 400 };
  window.document.scrollingElement = scrollingElement;
  const body = window.document.body;
  const origBody = { clientHeight: body.clientHeight, scrollHeight: body.scrollHeight };
  body.clientHeight = 900;
  body.scrollHeight = 900;

  const expected = { viewportSize: 300, scrollSize: 900, maxScroll: 600 };
  t.deepEqual(getScrollMetrics(body), expected);
  t.deepEqual(getScrollMetrics(window.document.documentElement), expected);
  t.deepEqual(getScrollMetrics(scrollingElement), expected);
  t.deepEqual(getScrollMetrics(null), expected);

  Object.assign(body, origBody);
  window.document.scrollingElement = origScrollingElement;
});

test('getIsDocumentRoot :: window, document roots and no root are the document scroller', t => {
  const origScrollingElement = window.document.scrollingElement;
  const scrollingElement = {};
  window.document.scrollingElement = scrollingElement;

  t.true(getIsDocumentRoot());
  t.true(getIsDocumentRoot(null));
  t.true(getIsDocumentRoot(window));
  t.true(getIsDocumentRoot(window.document.body));
  t.true(getIsDocumentRoot(window.document.documentElement));
  t.true(getIsDocumentRoot(scrollingElement));
  t.false(getIsDocumentRoot({ scrollTop: 0 }));

  window.document.scrollingElement = origScrollingElement;
});

test('index :: exports the scroll metrics and document root helpers', async t => {
  const fizban = await import('../index.js');

  t.is(fizban.getScrollMetrics, getScrollMetrics);
  t.is(fizban.getIsDocumentRoot, getIsDocumentRoot);
  t.is(typeof fizban.Scroll, 'function');
  t.is(typeof fizban.resolveScrollSource, 'function');
});
