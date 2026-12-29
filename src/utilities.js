/**
 * Returns a new Object with the properties of the first argument
 * assigned to it, and the second argument as its prototype, so
 * its properties are served as defaults.
 *
 * @param {Object} obj properties to assign
 * @param {Object|null} defaults
 * @return {Object}
 */
function defaultTo (obj, defaults) {
  return Object.assign(Object.create(defaults), obj);
}

/**
 * Interpolate from a to b by the factor t.
 *
 * @param {number} a start point
 * @param {number} b end point
 * @param {number} t interpolation factor
 * @param {number} e minimal possible delta between result and start, and between result and end
 * @return {number}
 */
function lerp (a, b, t, e) {
  let res = a * (1 - t) + b * t;

  if (e) {
    const deltaFromStart = res - a;
    if (Math.abs(deltaFromStart) < e) {
      res = a + e * Math.sign(deltaFromStart);
    }

    const deltaFromEnd = b - res;

    if (Math.abs(deltaFromEnd) < e) {
      return b;
    }
  }

  return res;
}

/**
 * Throttle a function to trigger once per animation frame.
 * Keeps the arguments from last call, even if that call gets ignored.
 *
 * @param {function} fn function to throttle
 * @return {function & {cancel: function(): void}}
 */
function frameThrottle (fn) {
  let frameId = 0;
  let throttled = false;

  function throttle () {
    if (!throttled) {
      throttled = true;

      frameId = window.requestAnimationFrame(() => {
        throttled = false;
        frameId = 0;
        fn();
      });
    }
  }

  throttle.cancel = function () {
    if (throttled) {
      window.cancelAnimationFrame(frameId);
      throttled = false;
      frameId = 0;
    }
  };

  return throttle;
}

/**
 * Debounce a function by interval in milliseconds.
 *
 * @param {function} fn
 * @param {number} interval
 * @return {function & {cancel: function(): void}}
 */
function debounce (fn, interval) {
  let debounced = 0;

  function bounce () {
    if (debounced) {
      window.clearTimeout(debounced);
    }

    debounced = window.setTimeout(() => {
      debounced = 0;
      fn();
    }, interval);
  }

  bounce.cancel = function () {
    if (debounced) {
      window.clearTimeout(debounced);
      debounced = 0;
    }
  };

  return bounce;
}

/**
 * Whether a scroll root is the document's scroller: none, the window, or the document's root, body or scrolling
 * element, which fizban all treats as the window.
 *
 * @param {Element|Window|null} [root]
 * @return {boolean}
 */
function getIsDocumentRoot (root) {
  const doc = window.document;

  return (
    !root ||
    root === window ||
    root === doc.body ||
    root === doc.documentElement ||
    root === doc.scrollingElement
  );
}

export {
  getIsDocumentRoot,
  defaultTo,
  lerp,
  frameThrottle,
  debounce
};
