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
 * @return {(function(): void)}
 */
function frameThrottle (fn) {
  let throttled = false;

  return function () {
    if (!throttled) {
      throttled = true;

      window.requestAnimationFrame(() => {
        throttled = false;
        fn();
      });
    }
  };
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
 *
 * @param {Element|Window} root
 * @param {boolean} [isHorizontal=false]
 * @return {ScrollMetrics}
 */
function getScrollMetrics (root, isHorizontal = false) {
  const doc = window.document;
  const el = (!root || root === window)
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
 * @return {{tick: function, destroy: function, clampToScrollRange: function}}
 */
function getController (config) {
  const _config = defaultTo(config, DEFAULTS$1);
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
        acc[key].push(scene);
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
    this.effect = null;
    const doc = window.document;
    const isDocumentRoot = (
      !this.config.root ||
      this.config.root === doc.body ||
      this.config.root === doc.documentElement ||
      this.config.root === doc.scrollingElement
    );
    // if no root or root is document root element then use window
    this.config.root = isDocumentRoot ? window : this.config.root;
    this.config.contentRoot = this.config.contentRoot || (isDocumentRoot ? doc.body : this.config.root.firstElementChild);
    this.config.resetProgress = this.config.resetProgress || this.resetProgress.bind(this);

    this._measure = this.config.measure || (() => {
      const root = this.config.root;
      // get current scroll position from window or element
      this.progress.p = this.config.horizontal
        ? root.scrollX || root.scrollLeft || 0
        : root.scrollY || root.scrollTop || 0;
    });

    this._trigger = frameThrottle(() => {
      this._measure?.();
      this.tick(true);
    });
  }

  /**
   * Setup event and effect, and reset progress and frame.
   */
  start () {
    this.setupEffect();
    this.setupEvent();
    this.resetProgress();
    this.tick();
  }

  /**
   * Removes event listener.
   */
  pause () {
    this.removeEvent();
  }

  /**
   * Reset progress in the DOM and inner state to given x and y.
   *
   * @param {Object} [scrollPosition]
   * @param {number} [scrollPosition.x]
   * @param {number} [scrollPosition.y]
   */
  resetProgress (scrollPosition = {}) {
    // get current scroll position (support window, element)
    const root = this.config.root;
    const x = scrollPosition.x || scrollPosition.x === 0 ? scrollPosition.x : root.scrollX || root.scrollLeft || 0;
    const y = scrollPosition.y || scrollPosition.y === 0 ? scrollPosition.y : root.scrollY || root.scrollTop || 0;
    let p = this.config.horizontal ? x : y;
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

    if (scrollPosition && ('x' in scrollPosition || 'y' in scrollPosition)) {
      this.config.root.scrollTo(x, y);
    }
  }

  /**
   * Handle animation frame work.
   *
   * @param {boolean} [clearLerpFrame] whether to cancel an existing lerp frame
   */
  tick (clearLerpFrame) {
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
   * Remove scroll handler.
   */
  removeEvent () {
    this.config.root.removeEventListener('scroll', this._trigger);
  }

  /**
   * Reset registered effect.
   */
  setupEffect () {
    this.removeEffect();
    this.effect = getController(this.config);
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
 * @property {boolean} [horizontal] whether to use the horizontal axis. Defaults to `false`.
 * @property {boolean} [transitionActive] whether to animate effect progress.
 * @property {number} [transitionFriction] between 0 to 1, amount of friction effect in the transition. 1 being no movement and 0 as no friction. Defaults to 0.4.
 * @property {boolean} [velocityActive] whether to calculate velocity with progress.
 * @property {number} [velocityMax] max possible value for velocity. Velocity value will be normalized according to this number, so it is kept between 0 and 1. Defaults to 1.
 * @property {boolean} [observeViewportEntry] whether to observe entry/exit of scenes into viewport for disabling/enabling them. Defaults to `true`.
 * @property {boolean} [viewportRootMargin] `rootMargin` option to be used for viewport observation. Defaults to `'7% 7%'`.
 * @property {boolean} [observeViewportResize] whether to observe resize of the layout viewport. Defaults to `false`.
 * @property {boolean} [observeSourcesResize] whether to observe resize of view-timeline source elements. Defaults to `false`.
 * @property {boolean} [observeContentResize] whether to observe resize of content root of the scroll container. Defaults to `false`.
 * @property {boolean} [clampToScrollRange] whether to clamp scroll progress to `[0, maxScroll]` before computing velocity. `maxScroll` is measured on start, and re-measured on resize when `observeContentResize` or `observeViewportResize` are on. Defaults to `false`.
 * @property {Element|Window} [root] the scrollable element, defaults to window.
 * @property {Element} [contentRoot] the root element for the content, defaults to first child of root or body element.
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
exports.resolveScrollSource = resolveScrollSource;
