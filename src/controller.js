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
 * @param {function(): void} [retick] re-applies progress after a refresh, instead of the last position
 * @return {{tick: function, destroy: function, clampToScrollRange: function, refresh: function, addScenes: function, removeScenes: function}}
 */
export function getController (config, retick) {
  const _config = defaultTo(config, DEFAULTS);
  const root = _config.root;
  const horizontal = _config.horizontal;
  const observeResize = _config.observeContentResize || _config.observeViewportResize;
  const observeRanges = _config.observeSourcesResize || observeResize;
  let viewportSize = getViewportSize(root, horizontal);
  let absoluteOffsetContext = getAbsoluteOffsetContext(root);
  let scrollMetrics = getScrollMetrics(root, horizontal);

  let lastP;
  let viewportObserver, rangesResizeObserver, contentResizeObserver, contentMutationObserver, contentResizeHandler, viewportResizeHandler, scrollportResizeObserver;

  // the caller's scenes in order, and the scene ticked for each
  let sources = [];
  const transformedBySource = new Map();
  // view-timeline scenes are resolved by group, i.e. by `groupId`, or alone
  const viewGroups = new Map();
  const viewGroupBySource = new Map();
  const viewGroupsBySource = new Map();
  // scroll-timeline scenes whose offsets depend on the scroll range, the viewport, or fonts
  const dynamicScrollScenes = new Set();
  // the caller's scenes by their `viewSource`, for viewport entry
  const sourcesByElement = new Map();

  /**
   * Resolve scenes' offsets with the cached measurements, joining view-timeline scenes to their group.
   *
   * @param {ScrollScene[]} scenes
   */
  function transformScenes (scenes) {
    const newViewGroups = new Map();

    scenes.forEach(scene => {
      if (getIsViewRangeScene(scene)) {
        const key = scene.groupId ? `group-${scene.groupId}` : scene;
        let groupScenes = newViewGroups.get(key);

        if (!groupScenes) {
          groupScenes = [];
          newViewGroups.set(key, groupScenes);
        }

        groupScenes.push(scene);
        return;
      }

      let transformedScene = getTransformedScrollScene(scene, scrollMetrics, absoluteOffsetContext);
      if (scene.viewSource) {
        // viewport entry toggles `disabled` on the user's scene object, so keep its identity
        transformedScene = Object.assign(scene, transformedScene);
      }
      if (getIsDynamicScrollScene(scene)) {
        dynamicScrollScenes.add(transformedScene);
      }
      transformedBySource.set(scene, transformedScene);
    });

    newViewGroups.forEach((groupSources, key) => {
      const transformedScenes = getTransformedSceneGroup(groupSources, root, viewportSize, horizontal, absoluteOffsetContext);
      let group = viewGroups.get(key);

      if (!group) {
        group = { key, viewSource: groupSources[0].viewSource, sources: [], scenes: [] };
        viewGroups.set(key, group);
        observeViewGroup(group);
      }

      group.sources.push(...groupSources);
      group.scenes.push(...transformedScenes);
      groupSources.forEach((scene, index) => {
        transformedBySource.set(scene, transformedScenes[index]);
        viewGroupBySource.set(scene, group);
      });
    });
  }

  /**
   * Re-resolve a view-timeline group from the scenes it already resolved.
   *
   * @param {{sources: ScrollScene[], scenes: ScrollScene[]}} group
   */
  function retransformViewGroup (group) {
    group.scenes = getTransformedSceneGroup(group.scenes, root, viewportSize, horizontal, absoluteOffsetContext);
    group.sources.forEach((scene, index) => {
      transformedBySource.set(scene, group.scenes[index]);
    });
  }

  /**
   * Rebuild the list of ticked scenes from the caller's scenes.
   */
  function updateScenes () {
    _config.scenes = sources.map(scene => transformedBySource.get(scene));
    _config.scenes.forEach((scene, index) => {scene.index = index;});
  }

  /*
   * Observers, created once a scene or option needs them.
   */

  function observeViewGroup (group) {
    let groups = viewGroupsBySource.get(group.viewSource);

    if (!groups) {
      groups = new Set();
      viewGroupsBySource.set(group.viewSource, groups);
      rangesResizeObserver?.observe(group.viewSource, {box: 'border-box'});
    }

    groups.add(group);
  }

  function unobserveViewGroup (group) {
    const groups = viewGroupsBySource.get(group.viewSource);

    groups.delete(group);
    if (!groups.size) {
      viewGroupsBySource.delete(group.viewSource);
      rangesResizeObserver?.unobserve(group.viewSource);
    }
  }

  /**
   * Observe resize of view-timeline subjects.
   */
  function setupRangesObserver () {
    if (rangesResizeObserver || !observeRanges || !viewGroups.size || !window.ResizeObserver) {
      return;
    }

    rangesResizeObserver = new window.ResizeObserver(function (entries) {
      entries.forEach(entry => {
        // TODO: try to optimize by using `const {blockSize, inlineSize} = entry.borderBoxSize[0]`
        viewGroupsBySource.get(entry.target)?.forEach(retransformViewGroup);
      });
      updateScenes();
    });

    viewGroupsBySource.forEach((groups, viewSource) => {
      rangesResizeObserver.observe(viewSource, {box: 'border-box'});
    });
  }

  /**
   * Observe resize of the content, all children of an element root unless a content root is given.
   */
  function setupContentObserver () {
    if (contentResizeObserver || !_config.observeContentResize || !window.ResizeObserver) {
      return;
    }

    const contentTargets = [];
    let observeChildren = false;

    if (root === window) {
      if (window.document.documentElement) {
        contentTargets.push(window.document.documentElement);
      }
      if (_config.contentRoot && _config.contentRoot !== window.document.documentElement) {
        contentTargets.push(_config.contentRoot);
      }
    }
    else if (_config.contentRoot && _config.contentRoot !== root.firstElementChild) {
      contentTargets.push(_config.contentRoot);
    }
    else {
      // the default content root is the first child, but any child can grow the scroll range
      observeChildren = true;
      contentTargets.push(...Array.from(root.children || []));
    }

    contentResizeHandler = contentResizeHandler || debounce(refresh, VIEWPORT_RESIZE_INTERVAL);
    contentResizeObserver = new window.ResizeObserver(contentResizeHandler);

    contentTargets.forEach(target => {
      contentResizeObserver.observe(target, {box: 'border-box'});
    });

    if (observeChildren && window.MutationObserver) {
      contentMutationObserver = new window.MutationObserver(function (mutations) {
        mutations.forEach(mutation => {
          mutation.addedNodes.forEach(node => {
            // an added child is reported by its first observation
            if (node.nodeType === 1) {
              contentResizeObserver.observe(node, {box: 'border-box'});
            }
          });
          mutation.removedNodes.forEach(node => {
            if (node.nodeType === 1) {
              contentResizeObserver.unobserve(node);
            }
          });
        });

        // a removed child isn't reported by the resize observer
        contentResizeHandler();
      });

      contentMutationObserver.observe(root, {childList: true});
    }
  }

  /**
   * Observe resize of the layout viewport, or the root's scrollport.
   */
  function setupViewportObserver () {
    if (viewportResizeHandler || !_config.observeViewportResize) {
      return;
    }

    if (root !== window && !window.ResizeObserver) {
      return;
    }

    viewportResizeHandler = debounce(refresh, VIEWPORT_RESIZE_INTERVAL);

    if (root === window) {
      window.addEventListener('resize', viewportResizeHandler);
    }
    else {
      scrollportResizeObserver = new window.ResizeObserver(viewportResizeHandler);
      scrollportResizeObserver.observe(root, {box: 'border-box'});
    }
  }

  /**
   * Create the observers the current scenes and options need, and observe the viewport entry of new scenes.
   *
   * @param {ScrollScene[]} scenes the caller's new scenes
   */
  function setupObservers (scenes) {
    setupRangesObserver();

    const observeScroll = viewGroups.size || dynamicScrollScenes.size || _config.clampToScrollRange;
    if (observeResize && observeScroll) {
      setupContentObserver();
      setupViewportObserver();
    }

    setupViewportEntryObserver(scenes);
  }

  /**
   * Observe entry and exit of scenes into view.
   *
   * @param {ScrollScene[]} scenes
   */
  function setupViewportEntryObserver (scenes) {
    if (!_config.observeViewportEntry || !window.IntersectionObserver) {
      return;
    }

    scenes.forEach(scene => {
      if (!scene.viewSource) {
        return;
      }

      viewportObserver = viewportObserver || new window.IntersectionObserver(function (intersections) {
        intersections.forEach(intersection => {
          (sourcesByElement.get(intersection.target) || []).forEach(source => {
            const transformedScene = transformedBySource.get(source);
            if (transformedScene) {
              transformedScene.disabled = !intersection.isIntersecting;
            }
          });
        });
      }, {
        root: root === window ? window.document : root,
        rootMargin: _config.viewportRootMargin,
        threshold: 0
      });

      let elementSources = sourcesByElement.get(scene.viewSource);

      if (!elementSources) {
        elementSources = new Set();
        sourcesByElement.set(scene.viewSource, elementSources);

        viewportObserver.observe(scene.viewSource);
      }

      elementSources.add(scene);
    });
  }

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
   * Re-measure viewport, scroll metrics, and offset context, and re-resolve all scenes' offsets that depend on them.
   * Called on observed resizes, and available to call when the layout changed unobserved.
   */
  function refresh () {
    absoluteOffsetContext = getAbsoluteOffsetContext(root);
    viewportSize = getViewportSize(root, horizontal);
    scrollMetrics = getScrollMetrics(root, horizontal);

    viewGroups.forEach(retransformViewGroup);

    dynamicScrollScenes.forEach(scene => {
      Object.assign(scene, getTransformedScrollScene(scene, scrollMetrics, absoluteOffsetContext));
    });

    updateScenes();

    // re-apply last progress on the new ranges, scroll position itself didn't change
    if (lastP !== undefined) {
      const p = lastP;
      lastP = undefined;

      if (retick) {
        retick();
      }
      else {
        tick({ p, vp: 0 });
      }
    }
  }

  /**
   * Run a scene's effect for a position.
   *
   * @param {ScrollScene} scene
   * @param {number} p
   * @param {number} velocity
   */
  function runScene (scene, p, velocity) {
    // if active
    if (!scene.disabled) {
      const {start, end, duration} = scene;
      // calculate scene's progress
      const progress = calcProgress(p, start, end, duration);

      // run effect
      scene.effect(scene, progress, velocity);
    }
  }

  /**
   * Add scenes, resolving only their offsets, and run them at the last position.
   *
   * @param {ScrollScene[]} scenes
   */
  function addScenes (scenes) {
    const newScenes = scenes.filter(scene => !transformedBySource.has(scene));

    if (!newScenes.length) {
      return;
    }

    sources = sources.concat(newScenes);
    transformScenes(newScenes);
    updateScenes();
    setupObservers(newScenes);

    // the position didn't change, so the next tick would bail out before reaching the new scenes
    if (lastP !== undefined) {
      newScenes.forEach(scene => runScene(transformedBySource.get(scene), lastP, 0));
    }
  }

  /**
   * Remove scenes, calling their `destroy()`.
   *
   * @param {ScrollScene[]} scenes
   */
  function removeScenes (scenes) {
    const removed = new Set(scenes.filter(scene => transformedBySource.has(scene)));

    if (!removed.size) {
      return;
    }

    sources = sources.filter(scene => !removed.has(scene));

    removed.forEach(scene => {
      const transformedScene = transformedBySource.get(scene);
      transformedBySource.delete(scene);
      dynamicScrollScenes.delete(transformedScene);

      const group = viewGroupBySource.get(scene);
      if (group) {
        const index = group.sources.indexOf(scene);
        group.sources.splice(index, 1);
        group.scenes.splice(index, 1);
        viewGroupBySource.delete(scene);

        if (!group.sources.length) {
          viewGroups.delete(group.key);
          unobserveViewGroup(group);
        }
      }

      const elementSources = scene.viewSource && sourcesByElement.get(scene.viewSource);
      if (elementSources) {
        elementSources.delete(scene);
        if (!elementSources.size) {
          sourcesByElement.delete(scene.viewSource);
          viewportObserver.unobserve(scene.viewSource);
        }
      }

      transformedScene.destroy?.();
    });

    updateScenes();
  }

  /*
   * Prepare scenes data.
   */
  sources = (config.scenes || []).slice();
  transformScenes(sources);
  updateScenes();
  setupObservers(sources);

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
      runScene(scene, p, velocity);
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

    if (contentMutationObserver) {
      contentMutationObserver.disconnect();
      contentMutationObserver = null;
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
      viewportResizeHandler = null;
    }
  }

  /**
   * Scroll controller.
   */
  return {
    tick,
    destroy,
    clampToScrollRange,
    refresh,
    addScenes,
    removeScenes
  };
}
