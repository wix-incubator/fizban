import * as fizban from '../../index.js';

const nextFrame = () => new Promise(resolve => window.requestAnimationFrame(() => resolve()));

function getScrollTarget (target) {
  return target ? document.querySelector(target) : window;
}

/**
 * Firefox and WebKit only accept px and % lengths in Web Animations range offsets, so resolve vh/vw/rem up front.
 *
 * @param {string} range
 * @return {string}
 */
function toAbsoluteLengths (range) {
  const docEl = document.documentElement;
  const unitSizes = {
    vh: docEl.clientHeight / 100,
    vw: docEl.clientWidth / 100,
    rem: parseFloat(getComputedStyle(docEl).fontSize)
  };

  return range.replace(/(-?\d*\.?\d+)(vh|vw|rem)\b/g, (_, value, unit) => `${parseFloat(value) * unitSizes[unit]}px`);
}

/**
 * In-page helpers driven by the Playwright specs through `window.e2e`.
 */
window.e2e = {
  fizban,
  calls: {},
  native: {},
  destroyed: {},
  instances: [],

  /**
   * Replace the page content with a fixture and reset recorded state.
   *
   * @param {string} html
   * @param {string} [css]
   */
  mount (html, css = '') {
    this.instances.forEach(instance => instance.destroy());
    this.instances = [];
    this.calls = {};
    this.native = {};
    this.destroyed = {};
    window.scrollTo(0, 0);
    document.getElementById('fixture-style').textContent = css;
    document.body.innerHTML = html;
  },

  /**
   * Create a Scroll instance that is destroyed on the next `mount()`.
   *
   * @param {scrollConfig} config
   * @return {Scroll}
   */
  create (config) {
    const instance = new fizban.Scroll(config);
    this.instances.push(instance);
    return instance;
  },

  /**
   * Returns an effect callback that records every invocation under `name`.
   *
   * @param {string} name
   * @return {EffectCallback}
   */
  recorder (name) {
    const calls = this.calls[name] = [];

    return (scene, progress, velocity) => {
      calls.push({ progress, velocity, start: scene.start, end: scene.end, duration: scene.duration });
    };
  },

  last (name) {
    const calls = this.calls[name] || [];
    return calls[calls.length - 1];
  },

  async frames (count = 3) {
    for (let i = 0; i < count; i++) {
      await nextFrame();
    }
  },

  async scrollTo ({ x = 0, y = 0, target } = {}) {
    getScrollTarget(target).scrollTo({ left: x, top: y, behavior: 'instant' });
    await this.frames();
  },

  scrollPosition ({ target, horizontal = false } = {}) {
    const root = getScrollTarget(target);

    if (root === window) {
      return horizontal ? window.scrollX : window.scrollY;
    }

    return horizontal ? root.scrollLeft : root.scrollTop;
  },

  supportsNativeTimelines () {
    return typeof window.ViewTimeline === 'function' &&
      typeof window.ScrollTimeline === 'function' &&
      CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
  },

  /**
   * Attach a native scroll-driven animation to be used as reference for fizban's progress.
   *
   * @param {string} name
   * @param {AnimationTimeline} timeline
   * @param {{rangeStart?: string, rangeEnd?: string}} [range]
   */
  addNativeReference (name, timeline, { rangeStart = 'normal', rangeEnd = 'normal' } = {}) {
    const probe = document.createElement('div');
    probe.style.cssText = 'position: fixed; top: 0; left: 0; width: 0; height: 0;';
    document.body.append(probe);

    this.native[name] = probe.animate(
      { opacity: [0, 1] },
      { timeline, rangeStart: toAbsoluteLengths(rangeStart), rangeEnd: toAbsoluteLengths(rangeEnd), fill: 'both' }
    );
  },

  nativeProgress (name) {
    return this.native[name]?.effect.getComputedTiming().progress ?? null;
  },

  /**
   * Scroll through each position and collect fizban's last progress next to the native reference.
   *
   * @param {{positions: number[], names: string[], target?: string, horizontal?: boolean}} options
   * @return {Promise<Array<{position: number, results: Object<string, {fizban: number, native: number}>}>>}
   */
  async sample ({ positions, names, target, horizontal = false }) {
    const rows = [];

    for (const position of positions) {
      await this.scrollTo(horizontal ? { x: position, target } : { y: position, target });

      const results = {};
      names.forEach(name => {
        results[name] = {
          fizban: this.last(name)?.progress,
          native: this.nativeProgress(name)
        };
      });

      rows.push({ position: this.scrollPosition({ target, horizontal }), results });
    }

    return rows;
  }
};
