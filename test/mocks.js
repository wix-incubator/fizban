const eventListeners = {
  scroll: new Set(),
  resize: new Set()
};

const eventListenerOptions = new Map();
let scrollToCalls = 0;
let animationFrameId = 0;

const _window = {
  eventListeners,
  eventListenerOptions,
  get scrollToCalls() {
    return scrollToCalls;
  },
  resetScrollToCalls() {
    scrollToCalls = 0;
  },
  scrollX: 0,
  scrollY: 0,
  document: {
    documentElement: {
      clientWidth: 500,
      clientHeight: 50,
      scrollWidth: 500,
      scrollHeight: 1050,
      style: {
        fontSize: '16px'
      }
    },
    body: {
      style: {
        transform: ''
      }
    }
  },
  scrollTo(x, y) {
    scrollToCalls++;
    _window.scrollX = x;
    _window.scrollY = y;

    eventListeners.scroll.forEach(listener => listener());
  },
  animationFrameHandlers: [],
  requestAnimationFrame(fn) {
    const handler = time => fn(time);
    handler.id = ++animationFrameId;
    _window.animationFrameHandlers.push(handler);
    return handler.id;
  },
  cancelAnimationFrame(id) {
    const index = _window.animationFrameHandlers.findIndex(handler => handler.id === id);
    if (index !== -1) {
      _window.animationFrameHandlers.splice(index, 1);
    }
  },
  executeAnimationFrame(prevTime = 0) {
    const time = prevTime + 1;

    if ( _window.intersectionEntries.length ) {
      _window.intersections.forEach(fn => fn(_window.intersectionEntries));
      _window.intersectionEntries.length = 0;
    }

    const handlers = _window.animationFrameHandlers.slice();
    _window.animationFrameHandlers.length = 0;
    handlers.forEach(fn => fn(time));
  },
  intersections: [],
  intersectionEntries: [],
  intersectionObservers: [],
  IntersectionObserver: function (fn) {
    window.intersections.push(fn);
    const observed = new Set();
    const instance = {
      observed,
      observe(target) {
        observed.add(target);
      },
      unobserve(target) {
        observed.delete(target);
      },
      disconnect() {
        observed.clear();
      }
    };
    _window.intersectionObservers.push(instance);
    return instance;
  },
  mutationObservers: [],
  MutationObserver: function (fn) {
    let disconnected = false;
    const instance = {
      targets: [],
      get disconnected() {
        return disconnected;
      },
      trigger(mutations) {
        if (!disconnected) {
          fn(mutations);
        }
      },
      observe(target, options) {
        instance.targets.push({ target, options });
      },
      disconnect() {
        disconnected = true;
      }
    };
    _window.mutationObservers.push(instance);
    return instance;
  },
  resizeObservers: [],
  ResizeObserver: function (fn) {
    const observed = new Set();
    let disconnected = false;
    const instance = {
      observed,
      get disconnected() {
        return disconnected;
      },
      trigger(entries = []) {
        if (!disconnected) {
          fn(entries);
        }
      },
      observe(target) {
        observed.add(target);
      },
      unobserve(target) {
        observed.delete(target);
      },
      disconnect() {
        disconnected = true;
        observed.clear();
      }
    };
    _window.resizeObservers.push(instance);
    return instance;
  },
  setTimeout(fn, delay) {
    return globalThis.setTimeout(fn, delay);
  },
  clearTimeout(id) {
    return globalThis.clearTimeout(id);
  },
  addEventListener(eventName, listener, options) {
    eventListeners[eventName].add(listener);
    eventListenerOptions.set(listener, options);
  },
  removeEventListener(eventName, listener) {
    eventListeners[eventName].delete(listener);
    eventListenerOptions.delete(listener);
  },
  getComputedStyle(element) {
    return element?.style || {};
  }
};

global.window = _window;
