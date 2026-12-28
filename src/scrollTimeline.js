import { getIsDocumentRoot } from './utilities.js';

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
export function resolveScrollSource (scroller = 'root', sourceElement) {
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
export function getScrollMetrics (root, isHorizontal = false) {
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
export function transformScrollRangeToOffset (range, scrollMetrics, absoluteOffsetContext) {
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
export function getIsDynamicScrollScene (scene) {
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
export function getTransformedScrollScene (scene, scrollMetrics, absoluteOffsetContext) {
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
