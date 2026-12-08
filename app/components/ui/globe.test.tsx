import type { COBEOptions } from "cobe";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { Globe } from "./globe";
import { TalentMap } from "~/features/onboarding/talent-map";
import { act, fireEvent, render } from "~/test/react-test-utils";

type GlobeState = Partial<COBEOptions>;

const cobe = vi.hoisted(() => ({
  created: [] as {
    destroyed: boolean;
    options: COBEOptions;
    updates: Partial<COBEOptions>[];
  }[],
  hasWebGl: true,
}));

/**
 * Stands in for cobe 2: like the real renderer, it wraps the canvas in a div
 * of its own when WebGL works, sets the canvas's buffer whenever it gets a
 * size, and returns no-ops without WebGL.
 */
vi.mock("cobe", () => ({
  default: (canvas: HTMLCanvasElement, options: COBEOptions) => {
    if (!cobe.hasWebGl) return { destroy: () => {}, update: () => {} };
    const wrapper = document.createElement("div");
    canvas.before(wrapper);
    wrapper.append(canvas);
    canvas.width = options.width * options.devicePixelRatio;
    canvas.height = options.height * options.devicePixelRatio;
    const globe = { destroyed: false, options, updates: [] as GlobeState[] };
    cobe.created.push(globe);
    return {
      destroy: () => {
        globe.destroyed = true;
      },
      update: (state: GlobeState) => {
        globe.updates.push(state);
        if (state.width && state.height) {
          canvas.width = state.width * options.devicePixelRatio;
          canvas.height = state.height * options.devicePixelRatio;
        }
      },
    };
  },
}));

/** Animation frames that run only when the test steps them. */
const frames = new Map<number, FrameRequestCallback>();
let nextFrame = 1;
const stepFrames = (count = 1) =>
  act(() => {
    for (let step = 0; step < count; step += 1) {
      const due = [...frames.values()];
      frames.clear();
      for (const callback of due) callback(performance.now());
    }
  });

/** The size the browser's layout gives the globe's canvases. */
let layoutWidth = 600;
const sizeObservers = new Set<{ callback: ResizeObserverCallback }>();
const windowResizeListeners = new Set<EventListenerOrEventListenerObject>();

/** Resizes the globe as the browser would: layout, observers and events. */
const resizeTo = (width: number) =>
  act(() => {
    layoutWidth = width;
    for (const observer of sizeObservers) {
      observer.callback(
        [
          {
            contentRect: { height: width, width },
          } as unknown as ResizeObserverEntry,
        ],
        observer as unknown as ResizeObserver,
      );
    }
    window.dispatchEvent(new Event("resize"));
  });

const sizeSubscriptions = () => sizeObservers.size + windowResizeListeners.size;

let reducedMotion = false;
const setReducedMotion = (value: boolean) => {
  reducedMotion = value;
};

const overlayDrawCalls = vi.fn();
const fakeContext2d = (canvas: HTMLCanvasElement) =>
  new Proxy(
    { canvas },
    {
      get: (target, key) =>
        key in target
          ? target[key as keyof typeof target]
          : (...args: unknown[]) => {
              overlayDrawCalls(key, ...args);
              return { addColorStop: () => {} };
            },
      set: () => true,
    },
  );

beforeEach(() => {
  cobe.created.length = 0;
  cobe.hasWebGl = true;
  frames.clear();
  sizeObservers.clear();
  windowResizeListeners.clear();
  overlayDrawCalls.mockClear();
  layoutWidth = 600;
  reducedMotion = false;

  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    const handle = nextFrame;
    nextFrame += 1;
    frames.set(handle, callback);
    return handle;
  });
  vi.stubGlobal("cancelAnimationFrame", (handle: number) => {
    frames.delete(handle);
  });
  vi.stubGlobal(
    "ResizeObserver",
    class {
      callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }
      observe() {
        sizeObservers.add(this);
      }
      unobserve() {
        sizeObservers.delete(this);
      }
      disconnect() {
        sizeObservers.delete(this);
      }
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: () => {},
    get matches() {
      return query.includes("reduced-motion") && reducedMotion;
    },
    media: query,
    removeEventListener: () => {},
  }));

  const addEventListener = window.addEventListener.bind(window);
  const removeEventListener = window.removeEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation(
    (type: string, listener: EventListenerOrEventListenerObject, options) => {
      if (type === "resize") windowResizeListeners.add(listener);
      addEventListener(type, listener, options);
    },
  );
  vi.spyOn(window, "removeEventListener").mockImplementation(
    (type: string, listener: EventListenerOrEventListenerObject, options) => {
      if (type === "resize") windowResizeListeners.delete(listener);
      removeEventListener(type, listener, options);
    },
  );

  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement, type: string) {
      return type === "2d" ? fakeContext2d(this) : null;
    } as HTMLCanvasElement["getContext"],
  );
  vi.spyOn(
    HTMLCanvasElement.prototype,
    "getBoundingClientRect",
  ).mockImplementation(
    () =>
      ({
        height: layoutWidth,
        width: layoutWidth,
      }) as DOMRect,
  );
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    () => layoutWidth,
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderGlobe = () => {
  const view = render(<Globe />);
  const layers = [...view.container.querySelectorAll("canvas")];
  const [canvas] = layers;
  if (!canvas) throw new Error("The globe's canvas is missing.");
  return { ...view, canvas, layers };
};

const buffers = (layers: HTMLCanvasElement[]) =>
  layers.map(({ height, width }) => ({ height, width }));

const opacities = (layers: HTMLCanvasElement[]) =>
  layers.map(({ style }) => style.opacity);

const theGlobe = () => {
  const globe = cobe.created.at(-1);
  if (!globe) throw new Error("No globe was created.");
  return globe;
};

const sizesSent = () =>
  theGlobe().updates.filter(
    (update) => "width" in update || "height" in update,
  );

const lastPhi = () => theGlobe().updates.at(-1)?.phi;

const phis = (count: number) => {
  const angles: (number | undefined)[] = [];
  for (let frame = 0; frame < count; frame += 1) {
    stepFrames();
    angles.push(lastPhi());
  }
  return angles;
};

describe("Globe", () => {
  describe("canvas size", () => {
    test("given: ordinary animation frames, should: send cobe no dimensions", () => {
      renderGlobe();

      stepFrames(10);

      expect(theGlobe().updates.length).toEqual(10);
      expect(sizesSent()).toEqual([]);
    });

    test("given: a real resize, should: send the new dimensions once and keep the overlay in step", () => {
      const { layers } = renderGlobe();
      stepFrames(3);

      resizeTo(480);
      stepFrames(5);

      expect(sizesSent()).toEqual([
        expect.objectContaining({ height: 480, width: 480 }),
      ]);
      expect(buffers(layers)).toEqual([
        { height: 480, width: 480 },
        { height: 480, width: 480 },
      ]);
    });

    test("given: the panel goes to 0×0 and back, should: release both buffers, stop drawing while hidden and restore the same renderer", () => {
      const { layers } = renderGlobe();
      stepFrames(3);

      resizeTo(0);
      stepFrames(2);
      const updatesWhileHidden = theGlobe().updates.length;
      stepFrames(10);

      expect(buffers(layers)).toEqual([
        { height: 0, width: 0 },
        { height: 0, width: 0 },
      ]);
      expect(theGlobe().updates.length).toEqual(updatesWhileHidden);
      expect(frames.size).toEqual(0);

      resizeTo(600);
      stepFrames(3);

      expect(cobe.created.length).toEqual(1);
      expect(sizesSent().at(-1)).toEqual(
        expect.objectContaining({ height: 600, width: 600 }),
      );
      expect(buffers(layers)).toEqual([
        { height: 600, width: 600 },
        { height: 600, width: 600 },
      ]);
      expect(theGlobe().updates.length).toEqual(updatesWhileHidden + 3);
    });

    test("given: a panel that is hidden from the first load and then shown, should: hold no buffers while hidden and bring both back in step", () => {
      layoutWidth = 0;
      const { layers } = renderGlobe();

      stepFrames(10);

      expect(buffers(layers)).toEqual([
        { height: 0, width: 0 },
        { height: 0, width: 0 },
      ]);
      expect(theGlobe().updates).toEqual([]);
      expect(frames.size).toEqual(0);

      resizeTo(600);
      stepFrames(3);

      expect(cobe.created.length).toEqual(1);
      expect(sizesSent()).toEqual([
        expect.objectContaining({ height: 600, width: 600 }),
      ]);
      expect(buffers(layers)).toEqual([
        { height: 600, width: 600 },
        { height: 600, width: 600 },
      ]);
    });
  });

  describe("lifecycle", () => {
    test("given: routine renders of the talent map's parent, should: keep one renderer, frame loop and size subscription", () => {
      const parent = (renders: number) => (
        <div data-renders={renders}>
          <TalentMap />
        </div>
      );
      const view = render(parent(0));
      stepFrames();
      const subscriptionsAfterMount = sizeSubscriptions();

      for (let renders = 1; renders <= 3; renders += 1) {
        view.rerender(parent(renders));
        stepFrames();
      }

      expect(cobe.created.length).toEqual(1);
      expect(frames.size).toEqual(1);
      expect(sizeSubscriptions()).toEqual(subscriptionsAfterMount);
    });

    test("given: a remount and re-entry, should: keep one frame loop and size subscription, and leave neither behind on unmount", () => {
      const first = renderGlobe();
      stepFrames(2);
      first.unmount();

      expect(frames.size).toEqual(0);
      expect(sizeSubscriptions()).toEqual(0);
      expect(cobe.created.map(({ destroyed }) => destroyed)).toEqual([true]);

      const second = renderGlobe();
      stepFrames(2);
      resizeTo(0);
      stepFrames();
      resizeTo(600);
      stepFrames(2);

      expect(frames.size).toEqual(1);
      expect(sizeSubscriptions()).toEqual(1);

      second.unmount();

      expect(frames.size).toEqual(0);
      expect(sizeSubscriptions()).toEqual(0);
      expect(cobe.created.map(({ destroyed }) => destroyed)).toEqual([
        true,
        true,
      ]);
    });

    test("given: a new globe, should: reveal both canvases together only after a drawn frame was painted", async () => {
      const { layers } = renderGlobe();
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));

      expect(opacities(layers)).toEqual(["", ""]);

      stepFrames();

      expect(opacities(layers)).toEqual(["", ""]);

      stepFrames();

      expect(opacities(layers)).toEqual(["1", "1"]);
    });

    test("given: no WebGL, should: run no frame loop, draw no overlay and reveal nothing", async () => {
      cobe.hasWebGl = false;
      const { layers } = renderGlobe();
      await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
      stepFrames(3);

      expect(frames.size).toEqual(0);
      expect(sizeSubscriptions()).toEqual(0);
      expect(opacities(layers)).toEqual(["", ""]);
      expect(overlayDrawCalls).not.toHaveBeenCalled();
    });
  });

  describe("markers", () => {
    test("given: the talent map's cities, should: pass cobe no markers and draw them on the overlay", () => {
      render(<TalentMap />);
      stepFrames(2);

      expect(theGlobe().options.markers).toEqual([]);
      expect(
        theGlobe().updates.every(({ markers }) => markers === undefined),
      ).toEqual(true);
      expect(
        overlayDrawCalls.mock.calls.filter(([method]) => method === "arc")
          .length,
      ).toBeGreaterThan(0);
    });
  });

  describe("motion", () => {
    test("given: no reduced-motion preference, should: rotate, pause while the pointer holds the globe and resume on release", () => {
      const { canvas } = renderGlobe();

      const turning = phis(3);
      fireEvent.pointerDown(canvas, { clientX: 100 });
      const held = phis(3);
      fireEvent.pointerUp(canvas, { clientX: 100 });
      const resumed = phis(3);

      expect(new Set(turning).size).toEqual(3);
      expect(new Set(held).size).toEqual(1);
      expect(new Set(resumed).size).toEqual(3);
      expect((resumed[2] ?? 0) - (resumed[1] ?? 0)).toBeCloseTo(0.005);
    });

    test("given: reduced motion, should: hold the first rendered angle, follow a drag and hold the angle after it", () => {
      reducedMotion = true;
      const { canvas } = renderGlobe();

      const atRest = phis(30);
      fireEvent.pointerDown(canvas, { clientX: 100 });
      fireEvent.mouseMove(canvas, { clientX: 380 });
      stepFrames();
      const dragged = lastPhi();
      fireEvent.pointerUp(canvas, { clientX: 380 });
      const released = phis(30);

      expect(new Set(atRest)).toEqual(new Set([atRest[0]]));
      expect((dragged ?? 0) - (atRest[0] ?? 0)).toBeCloseTo(280 / 1400);
      expect(new Set(released)).toEqual(new Set([dragged]));
    });

    test("given: reduced motion and a drag out and back in several moves, should: end at the starting angle and hold it", () => {
      reducedMotion = true;
      const { canvas } = renderGlobe();
      const start = phis(3).at(-1) ?? 0;

      fireEvent.pointerDown(canvas, { clientX: 100 });
      for (const clientX of [130, 160, 190, 220, 250]) {
        fireEvent.mouseMove(canvas, { clientX });
        stepFrames();
      }
      const outward = lastPhi() ?? 0;
      for (const clientX of [220, 190, 160, 130, 100]) {
        fireEvent.mouseMove(canvas, { clientX });
        stepFrames();
      }
      fireEvent.pointerUp(canvas, { clientX: 100 });
      const released = phis(10);

      expect(outward - start).toBeCloseTo(150 / 1400);
      for (const angle of released) expect(angle).toBeCloseTo(start);
    });

    test("given: the preference turns on during a settling drag and off again, should: keep the last visible angle on the same renderer", async () => {
      const { canvas } = renderGlobe();
      stepFrames(2);
      fireEvent.pointerDown(canvas, { clientX: 100 });
      fireEvent.mouseMove(canvas, { clientX: 380 });
      fireEvent.pointerUp(canvas, { clientX: 380 });
      const beforeDrag = lastPhi() ?? 0;
      await vi.waitFor(() => {
        stepFrames();
        expect((lastPhi() ?? 0) - beforeDrag).toBeGreaterThan(0.02);
      });
      const settling = lastPhi();

      setReducedMotion(true);
      const reduced = phis(5);
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      const later = phis(5);

      expect(new Set([...reduced, ...later])).toEqual(new Set([settling]));

      setReducedMotion(false);
      const resumed = phis(2);

      expect((resumed[0] ?? 0) - (settling ?? 0)).toBeCloseTo(0.005);
      expect(cobe.created.length).toEqual(1);
    });
  });
});
