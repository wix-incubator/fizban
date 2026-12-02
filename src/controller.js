import { debounce, defaultTo } from './utilities.js';
import { getTransformedSceneGroup } from './view.js';
import {
  getScrollMetrics,
  getIsDynamicScrollScene,
  getTransformedScrollScene
} from './scrollTimeline.js';

const VIEWPORT_RESIZE_INTERVAL = 100;

/**
 * @private
 * @type {scrollConfig}
 */
const DEFAULTS = {
  horizontal: false,
  observeViewportEntry: true,
  viewportRootMargin: '7% 7%',
  observeViewportResize: false,
  observeSourcesResize: false,
  observeContentResize: false,
};

/*
 * Utilities for scroll controller
 */


/**
 * Utility for calculating effect progress.
 *
 * @private
 * @param {number} p current scroll position
 * @param {number} start start position
 * @param {number} end end position
 * @param {number} duration duration of effect in scroll pixels
 * @return {number} effect progress, between 0 and 1
 */
function calcProgress (p, start, end, duration) {
  let progress = 0;

  if (p >= start && p <= end) {
    progress = duration ? (p - start) / duration : 1;
  }
  else if (p > end) {
    progress = 1;
  }

  return progress;
}

/**
 *
 * @param {Window|HTMLElement} root
 * @param {boolean} isHorizontal
 * @return {number}
 */
function getViewportSize (root, isHorizontal) {
  if (root === window) {
    return isHorizontal
        ? window.document.documentElement.clientWidth
        : window.document.documentElement.clientHeight;
  }

  return isHorizontal ? root.clientWidth : root.clientHeight;
}

/**
 * Check whether a scene is driven by a view timeline, i.e. has a viewSource and at least one named range.
 *
 * @param {ScrollScene} scene
 * @return {boolean}
 */
function getIsViewRangeScene (scene) {
  return Boolean(scene.viewSource && (typeof scene.duration === 'string' || scene.start?.name || scene.end?.name));
}

function getAbsoluteOffsetContext (root) {
  const docEl = window.document.documentElement;
  const rootFontSize = parseFloat(window.getComputedStyle?.(docEl)?.fontSize) || 16;
  const fontSize = (root && root !== window)
    ? (parseFloat(window.getComputedStyle?.(root)?.fontSize) || rootFontSize)
    : rootFontSize;

  return {
    viewportWidth: docEl.clientWidth,
    viewportHeight: docEl.clientHeight,
    rootFontSize,
    fontSize
  };
}

/*
 * Scroll controller factory
 */

/**
 * Initialize and return a scroll controller.
 *
 * @private
 * @param {scrollConfig} config
 * @return {{tick: function, destroy: function, clampToScrollRange: function}}
 */
export function getController (config) {
  const _config = defaultTo(config, DEFAULTS);
  const root = _config.root;
  const horizontal = _config.horizontal;
  const scenesByElement = new WeakMap();
  let viewportSize = getViewportSize(root, horizontal);
  let absoluteOffsetContext = getAbsoluteOffsetContext(root);
  let scrollMetrics = getScrollMetrics(root, horizontal);

  let lastP;
  let viewportObserver, rangesResizeObserver, contentResizeObserver, contentResizeHandler, viewportResizeHandler, scrollportResizeObserver;
  const rangesToObserve = [];
  const scrollRangesToObserve = [];
  const targetToSceneGroup = new Map();

  /*
   * Prepare scenes data.
   */
  _config.scenes = Object.values(
    // TODO(ameerf): find a polyfill and use groupBy instead of following reduce
    config.scenes.reduce((acc, scene, index) => {
      const key = scene.groupId ? `group-${scene.groupId}` : String(index);
      if (acc[key]) {
        acc[key].push(scene)
      } else {
        acc[key] = [scene];
      }
      return acc;
    },
    {})
  ).flatMap(sceneGroup => {
    const viewScenes = sceneGroup.filter(getIsViewRangeScene);
    let transformedViewScenes = [];

    if (viewScenes.length) {
      transformedViewScenes = getTransformedSceneGroup(viewScenes, root, viewportSize, horizontal, absoluteOffsetContext);
      if (_config.observeSourcesResize || _config.observeContentResize || _config.observeViewportResize) {
        rangesToObserve.push(transformedViewScenes);
      }
    }

    return sceneGroup.map(scene => {
      if (getIsViewRangeScene(scene)) {
        return transformedViewScenes[viewScenes.indexOf(scene)];
      }

      let transformedScene = getTransformedScrollScene(scene, scrollMetrics, absoluteOffsetContext);
      if (scene.viewSource) {
        // viewport entry toggles `disabled` on the user's scene object, so keep its identity
        transformedScene = Object.assign(scene, transformedScene);
      }
      if (getIsDynamicScrollScene(scene) && (_config.observeContentResize || _config.observeViewportResize)) {
        scrollRangesToObserve.push(transformedScene);
      }
      return transformedScene;
    });
  });
  _config.scenes.forEach((scene, index) => {scene.index = index;});

  /**
   * Clamp a scroll position to `[0, maxScroll]` using the cached scroll metrics.
   *
   * @param {number} p
   * @return {number}
   */
  function clampToScrollRange (p) {
    return Math.max(0, Math.min(p, scrollMetrics.maxScroll));
  }

  /**
   * Re-measure viewport, scroll metrics, and offset context, and recompute all observed ranges.
   */
  function refreshDynamicRanges () {
    absoluteOffsetContext = getAbsoluteOffsetContext(root);
    viewportSize = getViewportSize(root, horizontal);
    scrollMetrics = getScrollMetrics(root, horizontal);

    if (rangesToObserve.length) {
      const newRanges = rangesToObserve.map(sceneGroup => {
        const newSceneGroup = getTransformedSceneGroup(sceneGroup, root, viewportSize, horizontal, absoluteOffsetContext);
        newSceneGroup.forEach((scene, localIndex) => {_config.scenes[scene.index] = newSceneGroup[localIndex];});

        return newSceneGroup;
      });

      // reset cache
      rangesToObserve.length = 0;
      rangesToObserve.push(...newRanges);
      rangesToObserve.forEach(sceneGroup => {
        targetToSceneGroup.set(sceneGroup[0].viewSource, sceneGroup);
      });
    }

    scrollRangesToObserve.forEach(scene => {
      Object.assign(scene, getTransformedScrollScene(scene, scrollMetrics, absoluteOffsetContext));
    });

    // re-apply last progress on the new ranges, scroll position itself didn't change
    if (lastP !== undefined) {
      const p = lastP;
      lastP = undefined;
      tick({ p, vp: 0 });
    }
  }

  const shouldObserveScrollMetrics = _config.clampToScrollRange && (_config.observeContentResize || _config.observeViewportResize);

  if (rangesToObserve.length || scrollRangesToObserve.length || shouldObserveScrollMetrics) {
    if (window.ResizeObserver) {
      /*
       * Observe resize of view-timeline subjects.
       */
      if (rangesToObserve.length) {
        rangesResizeObserver = new window.ResizeObserver(function (entries) {
          entries.forEach(entry => {
            const sceneGroup = targetToSceneGroup.get(entry.target);
            // TODO: try to optimize by using `const {blockSize, inlineSize} = entry.borderBoxSize[0]`
            const transformedSceneGroup = getTransformedSceneGroup(sceneGroup, root, viewportSize, horizontal, absoluteOffsetContext);
            transformedSceneGroup.forEach((scene, localIndex) => {_config.scenes[scene.index] = transformedSceneGroup[localIndex];});
            // replace the old object from the cache with the new one
            rangesToObserve.splice(rangesToObserve.indexOf(sceneGroup), 1, transformedSceneGroup);
            targetToSceneGroup.set(entry.target, transformedSceneGroup);
          });
        });

        rangesToObserve.forEach(sceneGroup => {
          rangesResizeObserver.observe(sceneGroup[0].viewSource, {box: 'border-box'});
          targetToSceneGroup.set(sceneGroup[0].viewSource, sceneGroup);
        });
      }

      /*
       * Observe resize of content root.
       */
      if (_config.observeContentResize) {
        const contentTargets = [];
        if (root === window) {
          if (window.document.documentElement) {
            contentTargets.push(window.document.documentElement);
          }
          if (_config.contentRoot && _config.contentRoot !== window.document.documentElement) {
            contentTargets.push(_config.contentRoot);
          }
        } else if (_config.contentRoot) {
          contentTargets.push(_config.contentRoot);
        }

        if (contentTargets.length) {
          contentResizeHandler = debounce(refreshDynamicRanges, VIEWPORT_RESIZE_INTERVAL);
          contentResizeObserver = new window.ResizeObserver(contentResizeHandler);

          contentTargets.forEach(target => {
            contentResizeObserver.observe(target, {box: 'border-box'});
          });
        }
      }
    }

    if (_config.observeViewportResize) {
      viewportResizeHandler = debounce(refreshDynamicRanges, VIEWPORT_RESIZE_INTERVAL);

      if (root === window) {
        window.addEventListener('resize', viewportResizeHandler);
      }
      else if (window.ResizeObserver) {
        scrollportResizeObserver = new window.ResizeObserver(viewportResizeHandler);
        scrollportResizeObserver.observe(root, {box: 'border-box'});
      }
    }
  }

  /*
   * Observe entry and exit of scenes into view
   */
  if (_config.observeViewportEntry && window.IntersectionObserver) {
    viewportObserver = new window.IntersectionObserver(function (intersections) {
      intersections.forEach(intersection => {
        (scenesByElement.get(intersection.target) || []).forEach(scene => {
          scene.disabled = !intersection.isIntersecting;
        });
      });
    }, {
      root: root === window ? window.document : root,
      rootMargin: _config.viewportRootMargin,
      threshold: 0
    });

    _config.scenes.forEach(scene => {
      if (scene.viewSource) {
        let scenesArray = scenesByElement.get(scene.viewSource);

        if (!scenesArray) {
          scenesArray = [];
          scenesByElement.set(scene.viewSource, scenesArray);

          viewportObserver.observe(scene.viewSource);
        }

        scenesArray.push(scene);
      }
    });
  }

  /**
   * Updates progress in all scene effects.
   *
   * @private
   * @param {Object} progress
   * @param {number} progress.p
   * @param {number} progress.vp
   */
  function tick ({p, vp}) {
    p = +p.toFixed(1);

    const velocity = +vp.toFixed(4);

    // if nothing changed bail out
    if (p === lastP) return;

    /*
     * Perform scene progression.
     */
    for (let scene of _config.scenes) {
      // if active
      if (!scene.disabled) {
        const {start, end, duration} = scene;
        // calculate scene's progress
        const progress = calcProgress(p, start, end, duration);

        // run effect
        scene.effect(scene, progress, velocity);
      }
    }

    // cache last position
    lastP = p;
  }

  /**
   * Removes all side effects and deletes all objects.
   */
  function destroy () {
    _config.scenes.forEach(scene => scene.destroy?.());

    if (viewportObserver) {
      viewportObserver.disconnect();
      viewportObserver = null;
    }

    if (rangesResizeObserver) {
      rangesResizeObserver.disconnect();
      rangesResizeObserver = null;
    }

    if (contentResizeObserver) {
      contentResizeObserver.disconnect();
      contentResizeObserver = null;
    }

    if (contentResizeHandler) {
      contentResizeHandler.cancel();
      contentResizeHandler = null;
    }

    if (viewportResizeHandler) {
      viewportResizeHandler.cancel();
      if (scrollportResizeObserver) {
        scrollportResizeObserver.disconnect();
        scrollportResizeObserver = null;
      }
      else {
        window.removeEventListener('resize', viewportResizeHandler);
      }
    }
  }

  /**
   * Scroll controller.
   */
  return {
    tick,
    destroy,
    clampToScrollRange
  };
}
