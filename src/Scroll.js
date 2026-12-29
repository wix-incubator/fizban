import { getController } from './controller.js';
import { defaultTo, frameThrottle, getIsDocumentRoot, lerp } from './utilities.js';

/**
 * @private
 */
const DEFAULTS = {
  transitionActive: false,
  transitionFriction: 0.9,
  transitionEpsilon: 1,
  velocityActive: false,
  velocityMax: 1,
  clampToScrollRange: false
};

/**
 * @class Scroll
 * @param {scrollConfig} config
 *
 * @example
 * import { Scroll } from 'fizban';
 *
 * const scroll = new Scroll({
 *     scenes: [...]
 * });
 * scroll.start();
 */
export class Scroll {
  constructor (config = {}) {
    this.config = defaultTo(config, DEFAULTS);

    this.progress = {
      p: 0,
      prevP: 0,
      vp: 0
    };
    this.currentProgress = {
      p: 0,
      prevP: 0,
      vp: 0
    };

    this._lerpFrameId = 0;
    // -1 on an RTL horizontal axis, whose physical position runs from 0 to negative
    this._directionSign = 1;
    this.effect = null;
    const isDocumentRoot = getIsDocumentRoot(this.config.root);
    // if no root or root is document root element then use window
    this.config.root = isDocumentRoot ? window : this.config.root;
    this.config.contentRoot = this.config.contentRoot || (isDocumentRoot ? window.document.body : this.config.root.firstElementChild);
    this.config.resetProgress = this.config.resetProgress || this.resetProgress.bind(this);

    this._measure = this.config.measure || (() => {
      const root = this.config.root;
      // get current scroll position from window or element
      this.progress.p = this.config.horizontal
        ? this._toLogicalPosition(root.scrollX || root.scrollLeft || 0)
        : root.scrollY || root.scrollTop || 0;
    });

    this._trigger = frameThrottle(() => {
      this.measure();
      this.tick(true);
    });
  }

  /**
   * Setup event and effect, and reset progress and frame.
   * Progress is reset by `config.resetProgress` if given, otherwise from the position `measure()` reads.
   */
  start () {
    this.setupEffect();
    this.setupEvent();
    this.config.resetProgress();
    this.tick();
  }

  /**
   * Read the current scroll position into `progress.p`, by `config.measure` if given.
   * Only reads, so a caller that drives several instances can measure all of them before ticking any.
   */
  measure () {
    this._measure();
  }

  /**
   * Removes event listener.
   */
  pause () {
    this.removeEvent();
  }

  /**
   * Reset progress in the DOM and inner state to given x and y, or else to the position `measure()` reads.
   *
   * @param {Object} [scrollPosition]
   * @param {number} [scrollPosition.x]
   * @param {number} [scrollPosition.y]
   */
  resetProgress (scrollPosition = {}) {
    const root = this.config.root;
    const hasX = scrollPosition.x || scrollPosition.x === 0;
    const hasY = scrollPosition.y || scrollPosition.y === 0;
    let x, y, p;

    if (hasX || hasY) {
      // get current scroll position (support window, element) for the axis that isn't given
      x = hasX ? scrollPosition.x : root.scrollX || root.scrollLeft || 0;
      y = hasY ? scrollPosition.y : root.scrollY || root.scrollTop || 0;
      p = this.config.horizontal ? this._toLogicalPosition(x) : y;
    }
    else {
      this.measure();
      p = this.progress.p;
    }

    if (this.config.clampToScrollRange && this.effect) {
      p = this.effect.clampToScrollRange(p);
    }
    this.progress.p = p;
    this.progress.prevP = p;
    this.progress.vp = 0;

    if ( this.config.transitionActive ) {
      this.currentProgress.p = p;
      this.currentProgress.prevP = p;
      this.currentProgress.vp = 0;
    }

    if (hasX || hasY) {
      root.scrollTo(x, y);
    }
  }

  /**
   * Add scenes to a running instance, resolving only their offsets, and run them at the current progress.
   * Before `start()` they're only added to `config.scenes`.
   *
   * @param {ScrollScene[]} scenes
   */
  addScenes (scenes) {
    const current = this.config.scenes || [];
    const newScenes = scenes.filter(scene => !current.includes(scene));
    this.config.scenes = current.concat(newScenes);
    this.effect?.addScenes(newScenes);
  }

  /**
   * Remove scenes from the instance, calling their `destroy()` if it's running.
   *
   * @param {ScrollScene[]} scenes
   */
  removeScenes (scenes) {
    const removed = new Set(scenes);
    this.config.scenes = (this.config.scenes || []).filter(scene => !removed.has(scene));
    this.effect?.removeScenes(scenes);
  }

  /**
   * Re-measure the viewport, the scroll range and every scene's offsets, e.g. after a layout change that isn't
   * observed, and re-apply the current progress.
   */
  refresh () {
    if (this.effect) {
      this._directionSign = this._getDirectionSign();
      this.effect.refresh();
    }
  }

  /**
   * Handle animation frame work.
   *
   * @param {boolean} [clearLerpFrame] whether to cancel an existing lerp frame
   */
  tick (clearLerpFrame) {
    // a frame queued before the effect was removed has nothing to update
    if (!this.effect) {
      return;
    }

    const hasLerp = this.config.transitionActive;

    if (this.config.clampToScrollRange) {
      this.progress.p = this.effect.clampToScrollRange(this.progress.p);
    }

    // if transition is active interpolate to next point
    if (hasLerp) {
      this.lerp();
    }

    // choose the object we iterate on
    const progress = hasLerp ? this.currentProgress : this.progress;

    if (this.config.velocityActive) {
      const dp = progress.p - progress.prevP;
      const factorP = dp < 0 ? -1 : 1;
      progress.vp = Math.min(this.config.velocityMax, Math.abs(dp)) / this.config.velocityMax * factorP;
    }

    // update effect
    this.effect.tick(progress);

    if (hasLerp && (progress.p !== this.progress.p)) {
      if (clearLerpFrame && this._lerpFrameId) {
        window.cancelAnimationFrame(this._lerpFrameId);
      }

      this._lerpFrameId = window.requestAnimationFrame(() => this.tick());
    }

    progress.prevP = progress.p;
  }

  /**
   * Calculate current progress.
   */
  lerp () {
    this.currentProgress.p = lerp(this.currentProgress.p, this.progress.p, +(1 - this.config.transitionFriction).toFixed(3), this.config.transitionEpsilon);
  }

  /**
   * Stop the event and effect, and remove all DOM side-effects.
   */
  destroy () {
    this.pause();

    if (this._lerpFrameId) {
      window.cancelAnimationFrame(this._lerpFrameId);
      this._lerpFrameId = 0;
    }

    this.removeEffect();
  }

  /**
   * Register to scroll for triggering update.
   */
  setupEvent () {
    this.removeEvent();
    this.config.root.addEventListener('scroll', this._trigger, { passive: true });
  }

  /**
   * Remove scroll handler, and cancel its pending frame.
   */
  removeEvent () {
    this.config.root.removeEventListener('scroll', this._trigger);
    this._trigger.cancel();
  }

  /**
   * Reset registered effect.
   */
  setupEffect () {
    this.removeEffect();
    this._directionSign = this._getDirectionSign();
    // a clamped position may be past the range measured before a refresh, so it's measured again on refresh
    this.effect = getController(this.config, this.config.clampToScrollRange ? () => this._retick() : undefined);
  }

  /**
   * Re-apply progress from a fresh measure, with no velocity, after the effect's ranges were refreshed.
   *
   * @private
   */
  _retick () {
    this.measure();
    this.progress.p = this.effect.clampToScrollRange(this.progress.p);
    this.progress.prevP = this.progress.p;
    this.tick();
  }

  /**
   * @private
   * @return {number} -1 if the axis is the horizontal one of an RTL root, otherwise 1
   */
  _getDirectionSign () {
    if (!this.config.horizontal) {
      return 1;
    }

    const root = this.config.root;
    const element = root === window ? window.document.documentElement : root;
    return window.getComputedStyle(element)?.direction === 'rtl' ? -1 : 1;
  }

  /**
   * The logical position of a physical one on the scroll axis: an RTL horizontal axis runs from 0 to negative.
   *
   * @private
   * @param {number} position
   * @return {number}
   */
  _toLogicalPosition (position) {
    return position * this._directionSign || 0;
  }

  /**
   * Remove registered effect.
   */
  removeEffect () {
    this.effect && this.effect.destroy();
    this.effect = null;
  }
}

/**
 * @typedef {object} scrollConfig
 * @property {ScrollScene[]} scenes list of effect scenes to perform during scroll.
 * @property {boolean} [horizontal] whether to use the horizontal axis. Defaults to `false`. On an RTL root (by its `direction`, read on `setupEffect()` and `refresh()`) progress is the logical position, from 0 at the start edge, while `resetProgress()` takes physical positions as `scrollTo()` does.
 * @property {boolean} [transitionActive] whether to animate effect progress.
 * @property {number} [transitionFriction] between 0 to 1, amount of friction effect in the transition. 1 being no movement and 0 as no friction. Defaults to 0.4.
 * @property {boolean} [velocityActive] whether to calculate velocity with progress.
 * @property {number} [velocityMax] max possible value for velocity. Velocity value will be normalized according to this number, so it is kept between 0 and 1. Defaults to 1.
 * @property {boolean} [observeViewportEntry] whether to observe entry/exit of scenes into viewport for disabling/enabling them. Defaults to `true`.
 * @property {boolean} [viewportRootMargin] `rootMargin` option to be used for viewport observation. Defaults to `'7% 7%'`.
 * @property {boolean} [observeViewportResize] whether to observe resize of the layout viewport. Defaults to `false`.
 * @property {boolean} [observeSourcesResize] whether to observe resize of view-timeline source elements. Defaults to `false`.
 * @property {boolean} [observeContentResize] whether to observe resize of the scroll container's content: the content root if given, otherwise the document's root and body for the window, or all children of an element root, including ones added later. Defaults to `false`.
 * @property {boolean} [clampToScrollRange] whether to clamp scroll progress to `[0, maxScroll]` before computing velocity. `maxScroll` is measured on start, and re-measured on `refresh()` and on resize when `observeContentResize` or `observeViewportResize` are on, so it's never read on a scroll frame. Defaults to `false`.
 * @property {Element|Window} [root] the scrollable element, defaults to window.
 * @property {Element} [contentRoot] the root element for the content, defaults to first child of root or body element. Given for an element root, only it is observed for content resize, instead of all of the root's children.
 * @property {function(): void} [measure] reads the scroll position into the instance's `progress.p`, replacing the default read of the root's scroll position. Used on every scroll frame and when progress is reset without a position.
 * @property {function(): void} [resetProgress] resets the instance's progress on `start()`. Defaults to the instance's `resetProgress()`.
 */

/**
 * @typedef {Object} ScrollScene
 * @desc A configuration object for a scene. Must be provided an effect function, and either a start and end, a start and duration, or a duration as RangeName.
 * @example { effects: (scene, p) => { animation.currentTime = p; }, duration: 'contain' }
 * @property {EffectCallback} effect the effect to perform.
 * @property {number|RangeOffset} start scroll position in pixels where effect starts.
 * @property {number|RangeName} [duration] duration of effect in pixels. Defaults to end - start.
 * @property {number|RangeOffset} [end] scroll position in pixels where effect ends. Defaults to start + duration.
 * @property {boolean} [disabled] whether to perform updates on the scene. Defaults to false.
 * @property {Element} [viewSource] an element to be used for observing intersection with viewport for disabling/enabling the scene, or the source of a ViewTimeline if scene start/end are provided as ranges.
 * @property {function} [destroy] a function clean up the scene when it's controller is destroyed.
 * @property {string} [groupId] a string id for a group of scenes sharing same viewSource and part of the same overall animation
 */

/**
 * @typedef {function(scene: ScrollScene, progress: number, velocity: number): void} EffectCallback
 * @param {ScrollScene} scene
 * @param {number} progress
 * @param {number} velocity
 */

/**
 * @typedef {'entry' | 'contain' | 'exit' | 'cover' | 'entry-crossing' | 'exit-crossing'} RangeName
 */

/**
 * @typedef {Object} RangeOffset
 * @property {RangeName} name
 * @property {number} offset
 * @property {CSSUnitValue} [add]
 */

/**
 * @typedef {Object} CSSUnitValue
 * @property {number} value
 * @property {'px'|'vh'|'vw'} unit
 */

/**
 * @typedef {Object} AbsoluteOffsetContext
 * @property {number} viewportWidth
 * @property {number} viewportHeight
 * @property {number} [rootFontSize]
 * @property {number} [fontSize]
 */

/**
 * @typedef {number|string|{value?: number, unit?: string, offset?: number|string, add?: number|string}} ScrollRangeOffset
 * @desc A scroll-timeline offset: pixels as number, a CSS length/percentage/calc() string, or an object of value and unit.
 */

/**
 * @typedef {Object} ScrollMetrics
 * @property {number} viewportSize
 * @property {number} scrollSize
 * @property {number} maxScroll
 */
