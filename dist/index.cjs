'use strict';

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

/**
 * parses offsetString of the format calc(<length> + <length>)
 * @param {string|undefined} offsetString
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 */
function parseOffsetCalc$1(offsetString, absoluteOffsetContext) {
  const match = offsetString.match(/^calc\s*\(\s*(-?\d*\.?\d+((px)|([lsd]?vh)|([lsd]?vw)))\s*\+\s*(-?\d*\.?\d+((px)|([lsd]?vh)|([lsd]?vw)))\s*\)\s*$/);
  return transformAbsoluteOffsetToNumber(match[1], absoluteOffsetContext) + transformAbsoluteOffsetToNumber(match[6], absoluteOffsetContext);
}

/**
 * Convert an absolute offset as string to number of pixels
 *
 * @param {string|undefined} offsetString
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @return {number}
 */
function transformAbsoluteOffsetToNumber (offsetString, absoluteOffsetContext) {
  return offsetString
    ? /^-?\d*\.?\d+px$/.test(offsetString)
      ? parseFloat(offsetString)
      : /^-?\d*\.?\d+[lsd]?vh$/.test(offsetString)
        ? parseFloat(offsetString) * absoluteOffsetContext.viewportHeight / 100
        : /^-?\d*\.?\d+[lsd]?vw$/.test(offsetString)
          ? parseFloat(offsetString) * absoluteOffsetContext.viewportWidth / 100
          : /^calc\s*\(\s*-?\d*\.?\d+((px)|([lsd]?vh)|([lsd]?vw))\s*\+\s*-?\d*\.?\d+((px)|([lsd]?vh)|([lsd]?vw))\s*\)\s*$/.test(offsetString)
            ? parseOffsetCalc$1(offsetString, absoluteOffsetContext)
            : parseFloat(offsetString) || 0
    : 0;
}

/**
 * Convert a range into offset in pixels.
 *
 * @param {{name: RangeName, offset: number}} range
 * @param {number} viewportSize
 * @param {{start: number, end: number}} rect
 * @return {number}
 */
function transformRangeToPosition (range, viewportSize, rect) {
  const { name, offset = 0 } = range;
  const { start, end } = rect;
  const height = end - start;
  const percentage = offset / 100;

  let startPosition, duration;

  if (name === 'entry') {
    startPosition = start - viewportSize;
    duration = Math.min(viewportSize, height);
  }
  else if (name === 'entry-crossing') {
    startPosition = start - viewportSize;
    duration = height;
  }
  else if (name === 'contain') {
    startPosition = Math.min(end - viewportSize, start);
    // it's either VH - height OR height - VH; so it boils down to just the absolute value of that
    duration = Math.abs(viewportSize - height);
  }
  else if (name === 'exit') {
    startPosition = Math.max(start, end - viewportSize);
    duration = Math.min(viewportSize, height);
  }
  else if (name === 'exit-crossing') {
    startPosition = start;
    duration = height;
  }
  else if (name === 'cover') {
    startPosition = start - viewportSize;
    duration = height + viewportSize;
  }

  return (startPosition + percentage * duration) | 0;
}

/**
 * Convert an element's offset from its offsetParent into an offset from its parent element.
 *
 * @param {HTMLElement} element
 * @param {number} offset element's offset relative to its offsetParent
 * @param {boolean} isHorizontal
 * @return {number}
 */
function getOffsetWithinParent (element, offset, isHorizontal) {
  const parent = element.parentElement;

  if (!parent || parent === element.offsetParent || parent.offsetParent !== element.offsetParent) {
    return offset;
  }

  return offset - ((isHorizontal ? parent.offsetLeft : parent.offsetTop) || 0);
}

function computeStickinessIntoFullRange(offsetTree, absoluteStartOffset, absoluteEndOffset, viewportSize, isHorizontal) {
  let accumulatedOffset = 0;
  const newAbsoluteRange = {start: absoluteStartOffset, end: absoluteEndOffset};

  /*
   * loop from root down to subject
   * check for sticky positioned elements in the tree and add stuck intervals if needed
   */
  offsetTree.forEach((node, index) => {
    accumulatedOffset += node.offset;
    const sticky = node.sticky;

    if (sticky) {
      if ('end' in sticky) {
        const parent = offsetTree[index - 1]?.element;

        if (parent) {
          const elementSize = (isHorizontal ? node.element.offsetWidth : node.element.offsetHeight) || 0;
          const offsetFromViewEnd = elementSize + sticky.end - viewportSize;
          /*
           * Sticky bottom:
           * starts on the starting edge of element's parent - viewport size + element size + offset from bottom of view
           * ends on the element's offset + offset from bottom of view
           * duration is essentially element's offset
           */
          const stuckStart = accumulatedOffset + offsetFromViewEnd - node.offset;
          // check if stuckStart is before the point of scroll where the timeline starts
          const isBeforeStart = stuckStart < newAbsoluteRange.start;
          // check if stuckStart is inside the timeline's active scroll interval
          const isInsideDuration = !isBeforeStart && stuckStart <= absoluteEndOffset;

          let extraOffset = 0;
          if (isBeforeStart || isInsideDuration) {
            extraOffset = node.offset;
            newAbsoluteRange.end += extraOffset;
          }

          if (isBeforeStart) {
            newAbsoluteRange.start += extraOffset;
          }
        }
      }

      if ('start' in sticky) {
        // stuckStart is the amount needed to scroll to reach the stuck state
        const stuckStart = accumulatedOffset - sticky.start;

        // check if stuckStart is before (or exactly at) the point of scroll where the timeline starts
        const isBeforeStart = stuckStart <= newAbsoluteRange.start;
        // check if stuckStart is inside the timeline's active scroll interval
        const isInsideDuration = !isBeforeStart && stuckStart <= newAbsoluteRange.end;

        let extraOffset = 0;
        // the stuck interval is bounded by the sticky element's containing block, which isn't necessarily its offsetParent
        const parent = node.element.parentElement || offsetTree[index - 1]?.element;

        if (parent) {
          if (isBeforeStart || isInsideDuration) {
            const parentSize = (isHorizontal ? parent.offsetWidth : parent.offsetHeight) || 0;
            const elementOffset = getOffsetWithinParent(node.element, node.offset, isHorizontal);
            const elementSize = (isHorizontal ? node.element.offsetWidth : node.element.offsetHeight) || 0;

            extraOffset = parentSize - (elementOffset + elementSize);
            accumulatedOffset += extraOffset;
            newAbsoluteRange.end += extraOffset;
          }

          if (isBeforeStart) {
            newAbsoluteRange.start += extraOffset;
          }
        }
      }
    }
  });

  return newAbsoluteRange;
}

/**
 * Convert scene data in ranges into offsets in pixels.
 *
 * @param {ScrollScene} scene
 * @param {{start: number, end: number}} rect
 * @param {number} viewportSize
 * @param {boolean} isHorizontal
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @param {Array<{element: HTMLElement, offset: number, sticky: {start?: number, end?: number}}>} offsetTree
 * @return {ScrollScene}
 */
function transformSceneRangesToOffsets (scene, rect, viewportSize, isHorizontal, absoluteOffsetContext, offsetTree) {
  const { start, end } = scene;
  // keep the original duration so recomputing an already transformed scene doesn't reuse a resolved one
  const durationRange = 'durationRange' in scene ? scene.durationRange : scene.duration;

  let startOffset = start;
  let endOffset = end;
  let startRange = scene.startRange;
  let endRange = scene.endRange;

  if (typeof durationRange === 'string') {
    startRange = { name: durationRange, offset: 0 };
    endRange = { name: durationRange, offset: 100 };

    startOffset = transformRangeToPosition(startRange, viewportSize, rect);
    endOffset = transformRangeToPosition(endRange, viewportSize, rect);

    const newAbsoluteRange = computeStickinessIntoFullRange(offsetTree, startOffset, endOffset, viewportSize, isHorizontal);

    startOffset = newAbsoluteRange.start;
    endOffset = newAbsoluteRange.end;
  }
  else {
    if (startRange || start?.name) {
      startRange = startRange || start;

      const startAdd = transformAbsoluteOffsetToNumber(startRange.add, absoluteOffsetContext);
      const absoluteStartOffset = transformRangeToPosition({...startRange, offset: 0}, viewportSize, rect);
      const absoluteEndOffset = transformRangeToPosition({...startRange, offset: 100}, viewportSize, rect);
      // we take 0% to 100% of the named range for start, and we compute the position by adding the sticky addition for the given start offset
      const newAbsoluteRange = computeStickinessIntoFullRange(offsetTree, absoluteStartOffset, absoluteEndOffset, viewportSize, isHorizontal);

      startOffset = newAbsoluteRange.start + (startRange.offset / 100) * (newAbsoluteRange.end - newAbsoluteRange.start) + startAdd;
    }

    if (endRange || end?.name) {
      endRange = endRange || end;

      const endAdd = transformAbsoluteOffsetToNumber(endRange.add, absoluteOffsetContext);
      const absoluteStartOffset = transformRangeToPosition({...endRange, offset: 0}, viewportSize, rect);
      const absoluteEndOffset = transformRangeToPosition({...endRange, offset: 100}, viewportSize, rect);
      // we take 0% to 100% of the named range for end, and we compute the position by adding the sticky addition for the given end offset
      const newAbsoluteRange = computeStickinessIntoFullRange(offsetTree, absoluteStartOffset, absoluteEndOffset, viewportSize, isHorizontal);

      endOffset = newAbsoluteRange.start + (endRange.offset / 100) * (newAbsoluteRange.end - newAbsoluteRange.start) + endAdd;
    }
    else if (typeof durationRange === 'number') {
      endOffset = startOffset + durationRange;
    }
  }

  const duration = typeof durationRange === 'number' && durationRange
    ? durationRange
    : endOffset - startOffset;

  return {...scene, start: startOffset, end: endOffset, startRange, endRange, duration, durationRange };
}

/**
 * Check whether the position of an element is sticky.
 *
 * @param {CSSStyleDeclaration} style
 * @return {boolean}
 */
function getIsSticky (style) {
  return style.position === 'sticky';
}

/**
 * Check whether the position of an element is sticky.
 *
 * @param {CSSStyleDeclaration} style
 * @param {HTMLElement} offsetParent
 * @param {HTMLElement} root
 * @return {boolean}
 */
function getIsFixed (style, offsetParent, root) {
  return style.position === 'fixed' && (!offsetParent || offsetParent === window.document.body || offsetParent === root);
}

/**
 * Get start offset of an element in scroll direction.
 *
 * @param {CSSStyleDeclaration} style
 * @param {boolean} isHorizontal
 * @return {number}
 */
function getStickyStartOffset (style, isHorizontal) {
  return parseFloat(isHorizontal ? style.left : style.top);
}

/**
 * Get end offset of an element in scroll direction.
 *
 * @param {CSSStyleDeclaration} style
 * @param {boolean} isHorizontal
 * @return {number}
 */
function getStickyEndOffset (style, isHorizontal) {
  return parseFloat(isHorizontal ? style.right : style.bottom);
}

/**
 *
 * @param {HTMLElement} element
 * @param {boolean} isHorizontal
 * @param {boolean} isSticky
 * @return {number}
 */
function getRectStart (element, isHorizontal, isSticky) {
  // TODO: implement support for RTL writing-mode
  if (isSticky) {
    element.style.position = 'static';
  }

  const result = (isHorizontal ? element.offsetLeft : element.offsetTop) || 0;

  if (isSticky) {
    // assuming the sticky position came from a stylesheet and not set inline
    element.style.position = null;
  }

  return result
}

function getStickyData (style, isHorizontal) {
  let sticky;
  const stickyStart = getStickyStartOffset(style, isHorizontal);
  const stickyEnd = getStickyEndOffset(style, isHorizontal);
  const hasStickyStart = !isNaN(stickyStart);
  const hasStickyEnd = !isNaN(stickyEnd);

  if (hasStickyStart || hasStickyEnd) {
    sticky = {};

    if (hasStickyStart) {
      sticky.start = stickyStart;
    }
    if (hasStickyEnd) {
      sticky.end = stickyEnd;
    }
  }

  return sticky;
}

/**
 * Returns an array of converted scenes' data for grouped scenes (assumes same viewSource) from ranges into offsets in pixels.
 *
 * @param {ScrollScene[]} scenes
 * @param {Window|HTMLElement} root
 * @param {number} viewportSize
 * @param {boolean} isHorizontal
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @return {ScrollScene[]}
 */
function getTransformedSceneGroup (scenes, root, viewportSize, isHorizontal, absoluteOffsetContext) {
  const element = scenes[0].viewSource;
  const offsetTree = [];
  let size = (isHorizontal ? element.offsetWidth : element.offsetHeight) || 0;
  let elementLayoutStart = 0;
  let parent = element;

  while (parent) {
    const nodeStyle = window.getComputedStyle(parent);
    const isSticky = getIsSticky(nodeStyle);
    const sticky = isSticky ? getStickyData(nodeStyle, isHorizontal) : undefined;

    // get the base offset of the source element - before adding sticky intervals
    const offset = getRectStart(parent, isHorizontal, isSticky);

    // if we have sticky end (bottom or right) ignore offset for this element because it will stick to its parent's start edge
    if (!sticky || !('end' in sticky)) {
      elementLayoutStart += offset;
    }

    offsetTree.push({element: parent, offset, sticky});

    parent = parent.offsetParent;
    const isFixed = getIsFixed(nodeStyle, parent, root);
    if (isFixed) {
      break;
    } else if (parent === root) {
      offsetTree.push({element: parent, offset: 0});
      break;
    }
  }

  offsetTree.reverse();

  const transformedScenes = scenes.map(scene => ({
    ...transformSceneRangesToOffsets(
      scene,
      {start: elementLayoutStart, end: elementLayoutStart + size},
      viewportSize,
      isHorizontal,
      absoluteOffsetContext,
      offsetTree
    ),
  }));

  return transformedScenes;
}

const SCROLLABLE_OVERFLOW = new Set(['auto', 'scroll', 'hidden', 'overlay']);
const SINGLE_VALUE_RE = /^([+-]?(?:\d+\.?\d*|\.\d+))(px|%|percentage|[lsd]?vh|[lsd]?vw|vmin|vmax|rem|em)?$/i;
const DYNAMIC_UNIT_RE = /%|percentage|vh|vw|vmin|vmax|rem|em/i;

/**
 * Resolve a CSS ScrollTimeline scroller keyword to its scroll source (Element or Window).
 *
 * @param {'root'|'self'|'nearest'} [scroller='root']
 * @param {HTMLElement} [sourceElement]
 * @return {Element|Window}
 */
function resolveScrollSource (scroller = 'root', sourceElement) {
  if (!scroller || scroller === 'root') {
    return window;
  }

  if (scroller === 'self') {
    return sourceElement || window;
  }

  if (scroller === 'nearest') {
    const doc = window.document;
    let el = sourceElement?.parentElement || null;

    while (el && el !== doc.body && el !== doc.documentElement && el !== doc.scrollingElement) {
      const style = window.getComputedStyle(el);
      if (style) {
        const overflowY = style.overflowY || style['overflow-y'] || '';
        const overflowX = style.overflowX || style['overflow-x'] || '';
        const overflow = style.overflow || '';

        if (
          SCROLLABLE_OVERFLOW.has(overflowY) ||
          SCROLLABLE_OVERFLOW.has(overflowX) ||
          overflow.split(/\s+/).some(val => SCROLLABLE_OVERFLOW.has(val))
        ) {
          return el;
        }
      }

      el = el.parentElement || null;
    }

    return window;
  }

  return window;
}

/**
 * Compute scroll container viewport size, total scroll size, and maximum scroll offset.
 * The document's root, body and scrolling element are measured as the window's scroller.
 *
 * @param {Element|Window} root
 * @param {boolean} [isHorizontal=false]
 * @return {ScrollMetrics}
 */
function getScrollMetrics (root, isHorizontal = false) {
  const doc = window.document;
  const el = getIsDocumentRoot(root)
    ? (doc.scrollingElement || doc.documentElement)
    : root;

  const viewportSize = (isHorizontal ? el?.clientWidth : el?.clientHeight) || 0;
  const scrollSize = (isHorizontal ? el?.scrollWidth : el?.scrollHeight) || 0;
  const maxScroll = Math.max(0, scrollSize - viewportSize);

  return { viewportSize, scrollSize, maxScroll };
}

/**
 * Convert a numeric value + CSS unit into pixels.
 *
 * @param {number} value
 * @param {string} unit
 * @param {ScrollMetrics} scrollMetrics
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @return {number}
 */
function transformUnitValueToNumber (value, unit, scrollMetrics, absoluteOffsetContext) {
  const u = (unit || 'px').toLowerCase();

  switch (u) {
    case 'px':
      return value;
    case '%':
    case 'percentage':
      return (value / 100) * (scrollMetrics?.maxScroll || 0);
    case 'vh':
    case 'lvh':
    case 'svh':
    case 'dvh':
      return (value / 100) * (absoluteOffsetContext?.viewportHeight || 0);
    case 'vw':
    case 'lvw':
    case 'svw':
    case 'dvw':
      return (value / 100) * (absoluteOffsetContext?.viewportWidth || 0);
    case 'vmin':
      return (value / 100) * Math.min(absoluteOffsetContext?.viewportWidth || 0, absoluteOffsetContext?.viewportHeight || 0);
    case 'vmax':
      return (value / 100) * Math.max(absoluteOffsetContext?.viewportWidth || 0, absoluteOffsetContext?.viewportHeight || 0);
    case 'rem':
      return value * (absoluteOffsetContext?.rootFontSize || 16);
    case 'em':
      return value * (absoluteOffsetContext?.fontSize || absoluteOffsetContext?.rootFontSize || 16);
    default:
      return value;
  }
}

/**
 * Tokenize a CSS calc(...) expression into operators, parens, and value tokens.
 *
 * @param {string} expr
 * @return {string[]}
 */
function tokenizeCalc (expr) {
  const tokens = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(' || ch === ')' || ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push(ch);
      i++;
      continue;
    }

    if (expr.slice(i, i + 4).toLowerCase() === 'calc' && expr[i + 4] !== undefined && /[\s(]/.test(expr[i + 4])) {
      i += 4;
      continue;
    }

    const rest = expr.slice(i);
    const match = rest.match(/^(?:\d+\.?\d*|\.\d+)(?:px|%|percentage|[lsd]?vh|[lsd]?vw|vmin|vmax|rem|em)?/i);
    if (match) {
      tokens.push(match[0]);
      i += match[0].length;
      continue;
    }

    // Skip unrecognized character to avoid infinite loops
    i++;
  }

  return tokens;
}

/**
 * Parse and evaluate a CSS calc(...) expression into pixels.
 *
 * @param {string} expr
 * @param {ScrollMetrics} scrollMetrics
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @return {number}
 */
function parseOffsetCalc (expr, scrollMetrics, absoluteOffsetContext) {
  const tokens = tokenizeCalc(expr);
  let pos = 0;

  function parseAddSub () {
    let left = parseMulDiv();

    while (pos < tokens.length && (tokens[pos] === '+' || tokens[pos] === '-')) {
      const op = tokens[pos++];
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }

    return left;
  }

  function parseMulDiv () {
    let left = parseUnary();

    while (pos < tokens.length && (tokens[pos] === '*' || tokens[pos] === '/')) {
      const op = tokens[pos++];
      const right = parseUnary();
      left = op === '*' ? left * right : (right !== 0 ? left / right : 0);
    }

    return left;
  }

  function parseUnary () {
    if (pos >= tokens.length) return 0;

    const tok = tokens[pos];
    if (tok === '+') {
      pos++;
      return parseUnary();
    }
    if (tok === '-') {
      pos++;
      return -parseUnary();
    }
    if (tok === '(') {
      pos++;
      const val = parseAddSub();
      if (tokens[pos] === ')') pos++;
      return val;
    }

    pos++;
    const match = tok.match(SINGLE_VALUE_RE);
    if (match) {
      return transformUnitValueToNumber(parseFloat(match[1]), match[2] || 'px', scrollMetrics, absoluteOffsetContext);
    }

    return parseFloat(tok) || 0;
  }

  return parseAddSub();
}

/**
 * Convert a ScrollRangeOffset into number of pixels.
 *
 * @param {ScrollRangeOffset|undefined} range
 * @param {ScrollMetrics} scrollMetrics
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @return {number}
 */
function transformScrollRangeToOffset (range, scrollMetrics, absoluteOffsetContext) {
  if (range == null) {
    return 0;
  }

  if (typeof range === 'number') {
    return Number.isFinite(range) ? range : 0;
  }

  if (typeof range === 'string') {
    const trimmed = range.trim();
    if (!trimmed) return 0;

    if (/^calc\s*\(/i.test(trimmed)) {
      return parseOffsetCalc(trimmed, scrollMetrics, absoluteOffsetContext);
    }

    const match = trimmed.match(SINGLE_VALUE_RE);
    if (match) {
      return transformUnitValueToNumber(parseFloat(match[1]), match[2] || 'px', scrollMetrics, absoluteOffsetContext);
    }

    return parseFloat(trimmed) || 0;
  }

  if (typeof range === 'object') {
    let base = 0;

    if ('value' in range && range.value != null) {
      base = transformUnitValueToNumber(range.value, range.unit || 'px', scrollMetrics, absoluteOffsetContext);
    } else if ('offset' in range && range.offset != null) {
      base = typeof range.offset === 'string'
        ? transformScrollRangeToOffset(range.offset, scrollMetrics, absoluteOffsetContext)
        : transformUnitValueToNumber(range.offset, range.unit || '%', scrollMetrics, absoluteOffsetContext);
    }

    const add = range.add != null ? transformScrollRangeToOffset(range.add, scrollMetrics, absoluteOffsetContext) : 0;
    return base + add;
  }

  return 0;
}

/**
 * Check whether a single ScrollRangeOffset depends on viewport/scroll/font metrics.
 *
 * @param {ScrollRangeOffset|undefined} range
 * @return {boolean}
 */
function getIsDynamicRange (range) {
  if (range == null || typeof range === 'number') {
    return false;
  }

  if (typeof range === 'string') {
    return DYNAMIC_UNIT_RE.test(range);
  }

  if (typeof range === 'object') {
    if (range.unit && range.unit.toLowerCase() !== 'px') {
      return true;
    }
    if ('offset' in range && range.offset != null && !range.unit) {
      return typeof range.offset === 'number' || getIsDynamicRange(range.offset);
    }
    if (range.add != null && getIsDynamicRange(range.add)) {
      return true;
    }
  }

  return false;
}

/**
 * Get the original (unresolved) ranges of a scroll-timeline scene.
 *
 * @param {ScrollScene} scene
 * @return {{startRange: ScrollRangeOffset, endRange: ScrollRangeOffset, durationRange: ScrollRangeOffset}}
 */
function getSceneRanges (scene) {
  return {
    startRange: 'startRange' in scene ? scene.startRange : scene.start,
    endRange: 'endRange' in scene ? scene.endRange : scene.end,
    durationRange: 'durationRange' in scene ? scene.durationRange : scene.duration
  };
}

/**
 * Check whether a scroll-timeline scene's offsets need to be recomputed on resize.
 *
 * @param {ScrollScene} scene
 * @return {boolean}
 */
function getIsDynamicScrollScene (scene) {
  const { startRange, endRange, durationRange } = getSceneRanges(scene);

  if (endRange == null && durationRange == null) {
    return true;
  }

  return getIsDynamicRange(startRange) || getIsDynamicRange(endRange) || getIsDynamicRange(durationRange);
}

/**
 * Returns a converted scroll-timeline scene data from ranges into offsets in pixels.
 * Original ranges are preserved on the scene as startRange/endRange/durationRange for recomputation.
 *
 * @param {ScrollScene} scene
 * @param {ScrollMetrics} scrollMetrics
 * @param {AbsoluteOffsetContext} absoluteOffsetContext
 * @return {ScrollScene}
 */
function getTransformedScrollScene (scene, scrollMetrics, absoluteOffsetContext) {
  const { startRange, endRange, durationRange } = getSceneRanges(scene);

  const startOffset = transformScrollRangeToOffset(startRange, scrollMetrics, absoluteOffsetContext);
  let endOffset, duration;

  if (endRange != null) {
    endOffset = transformScrollRangeToOffset(endRange, scrollMetrics, absoluteOffsetContext);
    duration = endOffset - startOffset;
  } else if (durationRange != null) {
    duration = transformScrollRangeToOffset(durationRange, scrollMetrics, absoluteOffsetContext);
    endOffset = startOffset + duration;
  } else {
    endOffset = scrollMetrics?.maxScroll || 0;
    duration = endOffset - startOffset;
  }

  return {
    ...scene,
    start: startOffset,
    end: endOffset,
    duration,
    startRange,
    endRange,
    durationRange
  };
}

const VIEWPORT_RESIZE_INTERVAL = 100;

/**
 * @private
 * @type {scrollConfig}
 */
const DEFAULTS$1 = {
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
function getController (config, retick) {
  const _config = defaultTo(config, DEFAULTS$1);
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
class Scroll {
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

exports.Scroll = Scroll;
exports.getIsDocumentRoot = getIsDocumentRoot;
exports.getScrollMetrics = getScrollMetrics;
exports.resolveScrollSource = resolveScrollSource;
