import test from 'ava';
import './mocks.js';
import { Scroll } from '../src/Scroll.js';

test.beforeEach(() => {
  window.scrollY = 0;
  window.intersections.length = 0;
  window.animationFrameHandlers.length = 0;
  window.intersectionEntries.length = 0;
  window.eventListeners.scroll.clear()
  window.eventListeners.resize.clear()
})

test('constructor :: empty', t => {
  const scroll = new Scroll();

  t.is(scroll.config.root, window);
});

test('constructor :: config', t => {
  const scroll = new Scroll({transitionActive: true});

  t.is(scroll.config.transitionActive, true);
});

test('resetProgress', t => {
  const scrollPosition = {x: 10, y: 20};
  const scroll = new Scroll();

  scroll.resetProgress(scrollPosition);

  t.is(window.scrollX, scrollPosition.x);
  t.is(window.scrollY, scrollPosition.y);
  t.is(scroll.progress.p, scrollPosition.y);
});

test('resetProgress :: animationActive=true', t => {
  const scrollPosition = {x: 10, y: 20};
  const scroll = new Scroll({
    transitionActive: true
  });

  scroll.resetProgress(scrollPosition);

  t.is(window.scrollX, scrollPosition.x);
  t.is(window.scrollY, scrollPosition.y);
  t.is(scroll.progress.p, scrollPosition.y);
  t.is(scroll.currentProgress.p, scrollPosition.y);
});

test('start :: measure progress', t => {
  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect() {},
        start: 0,
        duration: 500
      }
    ]
  });

  scroll.start();

  window.scrollTo(10, 1000);
  window.executeAnimationFrame(0);

  t.is(scroll.progress.p, 1000);
});

test('start :: effect progress', t => {
  let progress = 0;
  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(scene, p) {
          progress = p;
        },
        start: 0,
        duration: 500
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 300);
  window.executeAnimationFrame(0);

  t.is(progress, 0.6);
});

test('start :: effect progress :: view ranges', t => {
  const element = {
    offsetHeight: 100,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 200,
      offsetParent: {
        offsetTop: 0
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 50}, // 275
        end: {name: 'contain', offset: 50}, // 325
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 250);
  window.executeAnimationFrame(0);

  t.is(progress, 0);

  window.scrollTo(0, 285);
  window.executeAnimationFrame(1);

  t.is(progress, 0.2);

  window.scrollTo(0, 300);
  window.executeAnimationFrame(2);

  t.is(progress, 0.5);

  window.scrollTo(0, 325);
  window.executeAnimationFrame(3);

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: add absolute offsets', t => {
  const element = {
    offsetHeight: 100,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 200,
      offsetParent: {
        offsetTop: 0
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 50, add: '-50px'}, // 225
        end: {name: 'contain', offset: 50, add: '-50vh'}, // 300
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 200);
  window.executeAnimationFrame(0);

  t.is(progress, 0);

  window.scrollTo(0, 250);
  window.executeAnimationFrame(1);

  t.is(+progress.toFixed(3), 0.333);

  window.scrollTo(0, 275);
  window.executeAnimationFrame(2);

  t.is(+progress.toFixed(3), 0.667);

  window.scrollTo(0, 300);
  window.executeAnimationFrame(3);

  t.is(progress, 1);

  window.scrollTo(0, 325);
  window.executeAnimationFrame(4);

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: duration range', t => {
  const element = {
    offsetHeight: 100,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 200,
      offsetParent: {
        offsetTop: 0
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        duration: 'contain', // 300 - 350
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 285);
  window.executeAnimationFrame(0);

  t.is(progress, 0);

  window.scrollTo(0, 300);
  window.executeAnimationFrame(1);

  t.is(progress, 0);

  window.scrollTo(0, 325);
  window.executeAnimationFrame(2);

  t.is(progress, 0.5);

  window.scrollTo(0, 350);
  window.executeAnimationFrame(3);

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky start element', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 50,
    offsetParent: {
      offsetTop: 100,
      offsetHeight: 200,
      offsetParent: {
        offsetTop: 0
      },
      style: {
        'overflow-y': 'visible'
      }
    },
    style: {
      position: 'sticky',
      top: '0px'
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 100
        end: {name: 'contain', offset: 100}, // 250
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 80);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(3), 0.333);

  window.scrollTo(0, 175);
  window.executeAnimationFrame();

  t.is(progress, 0.5);

  window.scrollTo(0, 250);
  window.executeAnimationFrame();

  t.is(progress, 1);

  window.scrollTo(0, 270);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky end element', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 50,
    offsetParent: {
      offsetTop: 100,
      offsetHeight: 200,
      offsetParent: {
        offsetTop: 0
      },
      style: {
        'overflow-y': 'visible'
      }
    },
    style: {
      position: 'sticky',
      bottom: '0px'
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'contain', offset: 0}, // 100
        end: {name: 'contain', offset: 100}, // 150
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 80);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 110);
  window.executeAnimationFrame();

  t.is(progress, 0.2);

  window.scrollTo(0, 125);
  window.executeAnimationFrame();

  t.is(progress, 0.5);

  window.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(progress, 1);

  window.scrollTo(0, 180);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky start parent before start', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 50,
      offsetHeight: 150,
      offsetParent: {
        offsetTop: 0,
        offsetHeight: 300,
        style: {
          'overflow-y': 'visible'
        }
      },
      style: {
        position: 'sticky',
        top: '0px'
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 200
        end: {name: 'contain', offset: 100}, // 250
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 200);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 225);
  window.executeAnimationFrame();

  t.is(+progress, 0.5);

  window.scrollTo(0, 250);
  window.executeAnimationFrame();

  t.is(progress, 1);

  window.scrollTo(0, 260);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky end parent before start', t => {
  const element = {
    offsetHeight: 25,
    offsetTop: 50,
    offsetParent: {
      offsetTop: 100,
      offsetHeight: 50,
      offsetParent: {
        offsetTop: 0,
        offsetHeight: 300,
        style: {
          'overflow-y': 'visible'
        }
      },
      style: {
        position: 'sticky',
        bottom: '0px'
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'exit', offset: 0}, // 150
        end: {name: 'exit', offset: 100}, // 175
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 160);
  window.executeAnimationFrame();

  t.is(+progress, 0.4);

  window.scrollTo(0, 170);
  window.executeAnimationFrame();

  t.is(+progress, 0.8);

  window.scrollTo(0, 175);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky start parent inside interval', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 0,
    offsetParent: {
      offsetTop: 50,
      offsetHeight: 150,
      offsetParent: {
        offsetTop: 0,
        offsetHeight: 300,
        style: {
          'overflow-y': 'visible'
        }
      },
      style: {
        position: 'sticky',
        top: '0px'
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 0
        end: {name: 'contain', offset: 100}, // 150
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 50);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(3), 0.333);

  window.scrollTo(0, 75);
  window.executeAnimationFrame();

  t.is(+progress, 0.5);

  window.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(3), 0.667);

  window.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(progress, 1);

  window.scrollTo(0, 160);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test.skip('start :: effect progress :: view ranges :: sticky start parent inside interval :: cover range', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 0,
    offsetParent: {
      offsetTop: 50,
      offsetHeight: 150,
      offsetParent: {
        offsetTop: 0,
        offsetHeight: 300,
        style: {
          'overflow-y': 'visible'
        }
      },
      style: {
        position: 'sticky',
        top: '0px'
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'cover', offset: 0}, // 0
        end: {name: 'cover', offset: 100}, // 300
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 50);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(3), 0.166);

  window.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(+progress, 0.5);

  window.scrollTo(0, 200);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(3), 0.667);

  window.scrollTo(0, 300);
  window.executeAnimationFrame();

  t.is(progress, 1);

  window.scrollTo(0, 500);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test.skip('start :: effect progress :: view ranges :: sticky end parent inside interval', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 50,
      offsetHeight: 150,
      offsetParent: {
        offsetTop: 0,
        offsetHeight: 300,
        style: {
          'overflow-y': 'visible'
        }
      },
      style: {
        position: 'sticky',
        bottom: '0px'
      }
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 50
        end: {name: 'exit', offset: 50}, // 175
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 50);
  window.executeAnimationFrame();

  t.is(+progress, 0);

  window.scrollTo(0, 75);
  window.executeAnimationFrame();

  t.is(+progress, 0.2);

  window.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(+progress, 0.4);

  window.scrollTo(0, 175);
  window.executeAnimationFrame();

  t.is(progress, 1);

  window.scrollTo(0, 200);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: with scroll parent', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 50,
      offsetHeight: 100,
      clientHeight: 100,
      style: {
        'overflow-y': 'hidden'
      },
      addEventListener: window.addEventListener,
      removeEventListener: window.removeEventListener,
      scrollTo(x, y) {
        root.scrollLeft = x;
        root.scrollTop = y;

        window.eventListeners.scroll.forEach(listener => listener());
      }
    }
  };
  const root = element.offsetParent;

  let progress = 0;

  const scroll = new Scroll({
    root,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 0
        end: {name: 'contain', offset: 100}, // 100
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.executeAnimationFrame();

  t.is(progress, 0);

  root.scrollTo(0, 50);
  window.executeAnimationFrame();

  t.is(progress, 0.5);

  root.scrollTo(0, 74);
  window.executeAnimationFrame();

  t.is(progress, 0.74);

  root.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(progress, 1);

  root.scrollTo(0, 120);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky start element :: with scroll parent', t => {
  const element = {
    offsetHeight: 50,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 50,
      offsetHeight: 200,
      offsetParent: {
        clientHeight: 100,
        offsetHeight: 100,
        style: {
          'overflow-y': 'hidden'
        },
        addEventListener: window.addEventListener,
        removeEventListener: window.removeEventListener,
        scrollTo(x, y) {
          root.scrollLeft = x;
          root.scrollTop = y;

          window.eventListeners.scroll.forEach(listener => listener());
        }
      }
    },
    style: {
      position: 'sticky',
      top: '50px'
    }
  };
  const root = element.offsetParent.offsetParent;

  let progress = 0;

  const scroll = new Scroll({
    root,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 50
        end: {name: 'contain', offset: 100}, // 200
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.executeAnimationFrame();

  t.is(progress, 0);

  root.scrollTo(0, 50);
  window.executeAnimationFrame();

  t.is(progress, 0);

  root.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(2), 0.33);

  root.scrollTo(0, 150);
  window.executeAnimationFrame();

  t.is(+progress.toFixed(2), 0.67);

  root.scrollTo(0, 200);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: view ranges :: sticky start element :: after end of range', t => {
  const element = {
    offsetHeight: 25,
    offsetTop: 50,
    offsetParent: {
      offsetTop: 100,
      offsetHeight: 200,
      offsetParent: {
        offsetTop: 0
      },
      style: {
        'overflow-y': 'visible'
      }
    },
    style: {
      position: 'sticky',
      top: '0px'
    }
  };

  let progress = 0;

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress = p;
        },
        start: {name: 'entry', offset: 0}, // 100
        end: {name: 'entry', offset: 100}, // 125
        viewSource: element
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 80);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 100);
  window.executeAnimationFrame();

  t.is(progress, 0);

  window.scrollTo(0, 110);
  window.executeAnimationFrame();

  t.is(progress, 0.4);

  window.scrollTo(0, 125);
  window.executeAnimationFrame();

  t.is(progress, 1);
});

test('start :: effect progress :: velocityActive=true', t => {
  let progress = 0;
  let velocity = 0;
  const scroll = new Scroll({
    root: window,
    velocityActive: true,
    velocityMax: 400,
    scenes: [
      {
        effect(scene, p, v) {
          progress = p;
          velocity = v;
        },
        start: 0,
        duration: 500
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 300);
  window.executeAnimationFrame(0);

  t.is(progress, 0.6);
  t.is(velocity, 300 / 400);
});

test('start :: effect progress :: velocityActive=true with transitionActive=true', t => {
  let progress = 0;
  let velocity = 0;
  const scroll = new Scroll({
    root: window,
    transitionActive:  true,
    transitionFriction: 0.5,
    velocityActive: true,
    velocityMax: 400,
    scenes: [
      {
        effect(scene, p, v) {
          progress = p;
          velocity = v;
        },
        start: 0,
        duration: 500
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 300);
  window.executeAnimationFrame(0);

  t.is(progress, 0.3);
  t.is(velocity, 150 / 400);
});

test('start :: effect progress :: transitionActive=true', t => {
  let progress = 0;
  const scroll = new Scroll({
    root: window,
    transitionActive: true,
    transitionFriction: 0.5,
    scenes: [
      {
        effect(scene, p) {
          progress = p;
        },
        start: 0,
        duration: 500
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 300);
  window.executeAnimationFrame(0);

  t.is(progress, 0.3);
});

test('viewport :: disable', t => {
  let progress = 0;
  const viewSource = {};
  const scrollY1 = 50;
  const scrollY2 = 300;
  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(scene, p) {
          progress = p;
        },
        start: 0,
        duration: 100,
        viewSource
      }
    ]
  });

  scroll.start();

  window.intersectionEntries.push({
    isIntersecting: true,
    target: viewSource
  });

  window.scrollTo(0, scrollY1);
  window.executeAnimationFrame(0);

  t.is(progress, 0.5);
  t.is(scroll.config.scenes[0].disabled, false);

  window.scrollTo(0, 75);
  window.executeAnimationFrame(0);

  t.is(progress, 0.75);

  window.scrollTo(0, scrollY2);
  window.intersectionEntries.push({
    isIntersecting: false,
    target: viewSource
  });
  window.executeAnimationFrame(1);

  t.is(scroll.config.scenes[0].disabled, true);
});

test('pause', t => {
  let progress = 0;
  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(scene, p) {
          progress = p;
        },
        start: 0,
        duration: 500
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 300);
  window.executeAnimationFrame(0);

  t.is(progress, 0.6);

  const scrollListenersSize = window.eventListeners.scroll.size

  scroll.pause();

  t.is(window.eventListeners.scroll.size, scrollListenersSize - 1);
});

test('destroy :: destroy scene', t => {
  let destroyed = false;
  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect() {},
        destroy() { destroyed = true; }
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 300);
  window.executeAnimationFrame();

  const scrollListenersSize = window.eventListeners.scroll.size

  scroll.destroy();

  t.is(window.eventListeners.scroll.size, scrollListenersSize - 1);
  t.is(scroll.effect === null, true);
  t.is(destroyed, true);
});

test('start :: effect progress :: view ranges :: sceneGroup', t => {
  const element = {
    offsetHeight: 100,
    offsetTop: 100,
    offsetParent: {
      offsetTop: 200,
      offsetParent: {
        offsetTop: 0
      }
    }
  };

  let progress = [0, 0];

  const scroll = new Scroll({
    root: window,
    scenes: [
      {
        effect(s, p) {
          progress[0] = p;
        },
        start: {name: 'entry', offset: 50}, // 275
        end: {name: 'contain', offset: 50}, // 325
        viewSource: element,
        groupId: 'awesomeGroup'
      },
      {
        effect(s, p) {
          progress[1] = p;
        },
        start: {name: 'cover', offset: 0}, // 250
        end: {name: 'exit', offset: 75}, // 387.5
        viewSource: element,
        groupId: 'awesomeGroup'
      }
    ]
  });

  scroll.start();

  window.scrollTo(0, 250);
  window.executeAnimationFrame(0);

  t.is(progress[0], 0);
  t.is(progress[1], 0);

  window.scrollTo(0, 285);
  window.executeAnimationFrame(1);

  t.is(progress[0], 0.2);
  t.is(+progress[1].toFixed(3), 0.255);

  window.scrollTo(0, 300);
  window.executeAnimationFrame(2);

  t.is(progress[0], 0.5);
  t.is(+progress[1].toFixed(3), 0.364);

  window.scrollTo(0, 325);
  window.executeAnimationFrame(3);

  t.is(progress[0], 1);
  t.is(+progress[1].toFixed(3), 0.545);

  window.scrollTo(0, 390);
  window.executeAnimationFrame(3);

  t.is(progress[0], 1);
  t.is(progress[1], 1);
});

test('constructor :: normalizes documentElement and scrollingElement to window', t => {
  const origScrollingElement = window.document.scrollingElement;
  const mockScrollingEl = { clientHeight: 50, scrollHeight: 1050 };
  window.document.scrollingElement = mockScrollingEl;

  t.is(new Scroll({ root: window.document.body }).config.root, window);
  t.is(new Scroll({ root: window.document.documentElement }).config.root, window);
  t.is(new Scroll({ root: mockScrollingEl }).config.root, window);

  window.document.scrollingElement = origScrollingElement;
});

test('setupEvent :: registers passive scroll listener', t => {
  const scroll = new Scroll({
    root: window,
    scenes: [{ effect() {}, start: 0, duration: 100 }]
  });

  scroll.start();

  const [listener] = [...window.eventListeners.scroll];
  t.deepEqual(window.eventListenerOptions.get(listener), { passive: true });

  scroll.destroy();
});

test('resetProgress :: only calls scrollTo when x or y is provided', t => {
  window.resetScrollToCalls();

  const scroll = new Scroll({
    root: window,
    scenes: [{ effect() {}, start: 0, duration: 100 }]
  });

  scroll.start();
  t.is(window.scrollToCalls, 0);

  scroll.resetProgress({});
  t.is(window.scrollToCalls, 0);

  scroll.resetProgress({ y: 40 });
  t.is(window.scrollToCalls, 1);
  t.is(window.scrollY, 40);

  scroll.destroy();
});

test('clampToScrollRange :: prevents overscroll bounce from inverting velocity sign', t => {
  const docEl = window.document.documentElement;
  const origClientHeight = docEl.clientHeight;
  const origScrollHeight = docEl.scrollHeight;
  docEl.clientHeight = 100;
  docEl.scrollHeight = 1100; // maxScroll = 1000

  const velocities = [];
  const scroll = new Scroll({
    root: window,
    velocityActive: true,
    velocityMax: 100,
    clampToScrollRange: true,
    scenes: [
      {
        effect(scene, p, v) {
          velocities.push({ p, v });
        },
        start: 0,
        end: 1000
      }
    ]
  });

  scroll.start();
  velocities.length = 0;

  // Scroll down then back up to 0
  window.scrollTo(0, 100);
  window.executeAnimationFrame();
  t.true(velocities.at(-1).v > 0);

  window.scrollTo(0, 0);
  window.executeAnimationFrame();
  t.true(velocities.at(-1).v < 0);

  const countAtTop = velocities.length;
  // Elastic overscroll past top and bounce back to 0
  window.scrollTo(0, -30);
  window.executeAnimationFrame();
  window.scrollTo(0, -10);
  window.executeAnimationFrame();
  window.scrollTo(0, 0);
  window.executeAnimationFrame();

  // No new positive velocity should have been emitted during overscroll bounce
  t.is(velocities.length, countAtTop);
  t.is(scroll.progress.p, 0);
  t.is(scroll.progress.vp, 0);

  // Scroll to bottom (maxScroll = 1000)
  window.scrollTo(0, 1000);
  window.executeAnimationFrame();
  t.true(velocities.at(-1).v > 0);

  const countAtBottom = velocities.length;
  // Elastic overscroll past bottom and bounce back to 1000
  window.scrollTo(0, 1040);
  window.executeAnimationFrame();
  window.scrollTo(0, 1015);
  window.executeAnimationFrame();
  window.scrollTo(0, 1000);
  window.executeAnimationFrame();

  // No negative velocity should have been emitted during bottom bounce
  t.is(velocities.length, countAtBottom);
  t.is(scroll.progress.p, 1000);
  t.is(scroll.progress.vp, 0);

  scroll.destroy();
  docEl.clientHeight = origClientHeight;
  docEl.scrollHeight = origScrollHeight;
});

test('scrollTimeline :: observeContentResize & observeViewportResize recompute bounds and re-tick with vp=0', async t => {
  const docEl = window.document.documentElement;
  const origClientHeight = docEl.clientHeight;
  const origScrollHeight = docEl.scrollHeight;
  docEl.clientHeight = 100;
  docEl.scrollHeight = 1100; // maxScroll = 1000
  window.resizeObservers.length = 0;

  let lastCall = null;
  const scroll = new Scroll({
    root: window,
    velocityActive: true,
    observeViewportEntry: false,
    observeContentResize: true,
    observeViewportResize: true,
    clampToScrollRange: true,
    scenes: [
      {
        effect(scene, p, v) {
          lastCall = { p, v };
        },
        start: '50%',
        end: '100%'
      }
    ]
  });

  scroll.start();

  // Scroll to 500 (50% of 1000 -> progress 0)
  window.scrollTo(0, 500);
  window.executeAnimationFrame();
  t.is(lastCall.p, 0);
  t.true(lastCall.v > 0);

  // Content shrinks so maxScroll becomes 600 (50% = 300, 100% = 600); stationary at y = 500 -> progress = (500 - 300) / 300
  docEl.scrollHeight = 700;
  t.true(window.resizeObservers.length > 0);
  const contentObserver = window.resizeObservers.at(-1);
  contentObserver.trigger([]);

  await new Promise(resolve => globalThis.setTimeout(resolve, 130));

  t.is(+lastCall.p.toFixed(3), 0.667);
  t.is(lastCall.v, 0);

  // Viewport grows so maxScroll becomes 500 (50% = 250, 100% = 500); stationary at y = 500 -> progress = 1
  docEl.clientHeight = 200;
  window.eventListeners.resize.forEach(listener => listener());

  await new Promise(resolve => globalThis.setTimeout(resolve, 130));

  t.is(lastCall.p, 1);
  t.is(lastCall.v, 0);

  scroll.destroy();
  t.true(contentObserver.disconnected);
  t.is(window.eventListeners.resize.size, 0);

  docEl.clientHeight = origClientHeight;
  docEl.scrollHeight = origScrollHeight;
});

test('clampToScrollRange :: reads scroll metrics only on start, not on every tick', t => {
  const docEl = window.document.documentElement;
  const origClientHeight = docEl.clientHeight;
  const origScrollHeight = docEl.scrollHeight;
  let scrollHeightReads = 0;
  docEl.clientHeight = 100;
  Object.defineProperty(docEl, 'scrollHeight', {
    configurable: true,
    get () {
      scrollHeightReads++;
      return 1100; // maxScroll = 1000
    }
  });

  const scroll = new Scroll({
    root: window,
    clampToScrollRange: true,
    observeViewportEntry: false,
    scenes: [{ effect() {}, start: 0, end: 1000 }]
  });

  scroll.start();
  const readsOnStart = scrollHeightReads;
  t.true(readsOnStart > 0);

  window.scrollTo(0, 100);
  window.executeAnimationFrame();
  window.scrollTo(0, 1200);
  window.executeAnimationFrame();
  scroll.resetProgress({ y: 1300 });

  t.is(scrollHeightReads, readsOnStart);
  t.is(scroll.progress.p, 1000);

  scroll.destroy();
  Object.defineProperty(docEl, 'scrollHeight', { configurable: true, enumerable: true, writable: true, value: origScrollHeight });
  docEl.clientHeight = origClientHeight;
});

test('clampToScrollRange :: re-measures maxScroll on content resize without dynamic ranges', async t => {
  const docEl = window.document.documentElement;
  const origClientHeight = docEl.clientHeight;
  const origScrollHeight = docEl.scrollHeight;
  docEl.clientHeight = 100;
  docEl.scrollHeight = 1100; // maxScroll = 1000
  window.resizeObservers.length = 0;

  const scroll = new Scroll({
    root: window,
    clampToScrollRange: true,
    observeContentResize: true,
    observeViewportEntry: false,
    scenes: [{ effect() {}, start: 0, end: 2000 }]
  });

  scroll.start();

  window.scrollTo(0, 1500);
  window.executeAnimationFrame();
  t.is(scroll.progress.p, 1000);

  // content grows so maxScroll becomes 2000
  docEl.scrollHeight = 2100;
  window.resizeObservers.at(-1).trigger([]);

  await new Promise(resolve => globalThis.setTimeout(resolve, 130));

  window.scrollTo(0, 1500);
  window.executeAnimationFrame();
  t.is(scroll.progress.p, 1500);

  scroll.destroy();
  docEl.clientHeight = origClientHeight;
  docEl.scrollHeight = origScrollHeight;
});

test('observeSourcesResize :: repeated resize of one source keeps other sources cached for refresh', async t => {
  const elementA = { offsetHeight: 100, offsetTop: 200, offsetParent: { offsetTop: 0 } };
  const elementB = { offsetHeight: 100, offsetTop: 500, offsetParent: { offsetTop: 0 } };
  window.resizeObservers.length = 0;

  let progressB = 0;
  const scroll = new Scroll({
    root: window,
    observeViewportEntry: false,
    observeSourcesResize: true,
    observeViewportResize: true,
    scenes: [
      { effect() {}, duration: 'cover', viewSource: elementA },
      { effect(s, p) { progressB = p; }, duration: 'cover', viewSource: elementB } // 450 -> 600
    ]
  });

  scroll.start();

  window.scrollTo(0, 525);
  window.executeAnimationFrame();
  t.is(progressB, 0.5);

  const sourcesObserver = window.resizeObservers[0];
  sourcesObserver.trigger([{ target: elementA }]);
  sourcesObserver.trigger([{ target: elementA }]);

  // B moves up, picked up on next full refresh: 350 -> 500
  elementB.offsetTop = 400;
  window.eventListeners.resize.forEach(listener => listener());

  await new Promise(resolve => globalThis.setTimeout(resolve, 130));

  t.is(progressB, 1);

  scroll.destroy();
});
test('destroy :: cancels the frame queued by a scroll event', t => {
  let calls = 0;
  const scroll = new Scroll({
    root: window,
    scenes: [{ effect() { calls++; }, start: 0, duration: 500 }]
  });

  scroll.start();
  calls = 0;

  window.scrollTo(0, 100);
  t.is(window.animationFrameHandlers.length, 1);

  scroll.destroy();

  t.is(window.animationFrameHandlers.length, 0);
  t.notThrows(() => window.executeAnimationFrame());
  t.is(calls, 0);
});

test('pause :: cancels the queued frame and lets the next scroll queue a new one', t => {
  let progress = 0;
  const scroll = new Scroll({
    root: window,
    scenes: [{ effect(scene, p) { progress = p; }, start: 0, duration: 500 }]
  });

  scroll.start();
  window.scrollTo(0, 100);
  scroll.pause();
  t.is(window.animationFrameHandlers.length, 0);

  scroll.setupEvent();
  window.scrollTo(0, 250);
  window.executeAnimationFrame();

  t.is(progress, 0.5);
  scroll.destroy();
});

test('destroy :: cancels a pending transition frame', t => {
  const scroll = new Scroll({
    root: window,
    transitionActive: true,
    scenes: [{ effect() {}, start: 0, duration: 500 }]
  });

  scroll.start();
  window.scrollTo(0, 300);
  window.executeAnimationFrame();
  t.true(window.animationFrameHandlers.length > 0);

  scroll.destroy();

  t.is(window.animationFrameHandlers.length, 0);
});

test('tick :: is a no-op once the effect is removed', t => {
  const scroll = new Scroll({
    root: window,
    scenes: [{ effect() {}, start: 0, duration: 500 }]
  });

  scroll.start();
  scroll.removeEffect();

  t.notThrows(() => scroll.tick());
});

test('start :: resets progress from config.measure', t => {
  window.scrollY = 300;
  const calls = [];
  const scroll = new Scroll({
    root: window,
    velocityActive: true,
    measure () {
      scroll.progress.p = 120;
    },
    scenes: [{ effect(scene, p, v) { calls.push({ p, v }); }, start: 0, duration: 200 }]
  });

  scroll.start();

  t.deepEqual(scroll.progress, { p: 120, prevP: 120, vp: 0 });
  t.deepEqual(calls, [{ p: 0.6, v: 0 }]);
  scroll.destroy();
});

test('start :: calls config.resetProgress', t => {
  let resets = 0;
  const scroll = new Scroll({
    root: window,
    resetProgress () {
      resets++;
      Object.assign(scroll.progress, { p: 50, prevP: 50, vp: 0 });
    },
    scenes: [{ effect() {}, start: 0, duration: 100 }]
  });

  scroll.start();

  t.is(resets, 1);
  t.is(scroll.progress.p, 50);
  scroll.destroy();
});

test('measure :: reads the scroll position, or uses config.measure', t => {
  const scroll = new Scroll({ root: window, scenes: [] });
  window.scrollY = 240;
  scroll.measure();
  t.is(scroll.progress.p, 240);

  const custom = new Scroll({
    root: window,
    scenes: [],
    measure () {
      custom.progress.p = 7;
    }
  });
  custom.measure();
  t.is(custom.progress.p, 7);
});

test('resetProgress :: with one axis given, reads the other from the root', t => {
  window.scrollX = 30;
  window.scrollY = 0;
  const scroll = new Scroll({ root: window, scenes: [] });

  scroll.resetProgress({ y: 80 });

  t.is(window.scrollX, 30);
  t.is(window.scrollY, 80);
  t.is(scroll.progress.p, 80);
  window.scrollX = 0;
});
