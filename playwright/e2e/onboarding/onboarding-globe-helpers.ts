import type { Page } from "@playwright/test";

/** The share of the canvas's half width that cobe draws the sphere with. */
export const SPHERE_RADIUS_SHARE = 0.8;

/** The degrees of rotation the globe turns on each animation frame. */
export const PHI_PER_FRAME = 0.005;

export type RgbaImage = {
  data: Uint8Array | Uint8ClampedArray;
  height: number;
  width: number;
};

export type GlobePixelStats = {
  /** The drawn sphere's extent along the middle row and column. */
  drawnSphere: { bottom: number; left: number; right: number; top: number };
  /** The sphere's radius in canvas pixels, as cobe projects it. */
  expectedRadius: number;
  /** Ink pixels that belong to the biggest connected marker blob. */
  largestMarkerBlob: number;
  /** Mid-gray pixels on the sphere, the map's land dots. */
  mapDotPixels: number;
  /** Dark, opaque marker pixels on the sphere. */
  markerInkOnSphere: number;
  /** Dark, opaque marker pixels outside the sphere's edge. */
  markerInkOutsideSphere: number;
  /** The share of the sphere's pixels that are pale and opaque. */
  paleSphereShare: number;
};

const OPAQUE_ALPHA = 128;
const SPHERE_ALPHA = 242;
const INK_LUMINANCE = 0.2;
const DOT_LUMINANCE = 0.75;
const PALE_LUMINANCE = 0.75;
const EDGE_MARGIN_SHARE = 0.03;

const channel = (data: RgbaImage["data"], index: number) => data[index] ?? 0;

const luminanceAt = (data: RgbaImage["data"], index: number) =>
  (channel(data, index) + channel(data, index + 1) + channel(data, index + 2)) /
  (3 * 255);

const largestBlobArea = ({
  height,
  mask,
  width,
}: {
  height: number;
  mask: Uint8Array;
  width: number;
}) => {
  const seen = new Uint8Array(mask.length);
  let largest = 0;
  const stack: number[] = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    seen[start] = 1;
    stack.push(start);
    let area = 0;
    for (let pixel = stack.pop(); pixel !== undefined; pixel = stack.pop()) {
      area += 1;
      const x = pixel % width;
      const y = (pixel - x) / width;
      const neighbors = [
        x > 0 ? pixel - 1 : -1,
        x < width - 1 ? pixel + 1 : -1,
        y > 0 ? pixel - width : -1,
        y < height - 1 ? pixel + width : -1,
      ];
      for (const neighbor of neighbors) {
        if (neighbor >= 0 && mask[neighbor] && !seen[neighbor]) {
          seen[neighbor] = 1;
          stack.push(neighbor);
        }
      }
    }
    largest = Math.max(largest, area);
  }
  return largest;
};

const isSpherePixel = (data: RgbaImage["data"], index: number) =>
  channel(data, index + 3) >= SPHERE_ALPHA;

const findDrawnSphere = ({ data, height, width }: RgbaImage) => {
  const row = Math.floor(height / 2);
  const column = Math.floor(width / 2);
  const rowHits: number[] = [];
  const columnHits: number[] = [];
  for (let x = 0; x < width; x += 1) {
    if (isSpherePixel(data, (row * width + x) * 4)) rowHits.push(x);
  }
  for (let y = 0; y < height; y += 1) {
    if (isSpherePixel(data, (y * width + column) * 4)) columnHits.push(y);
  }
  return {
    bottom: columnHits.at(-1) ?? -1,
    left: rowHits[0] ?? -1,
    right: rowHits.at(-1) ?? -1,
    top: columnHits[0] ?? -1,
  };
};

/**
 * Classifies the pixels of a globe canvas read back from WebGL: the pale
 * sphere, its gray land dots, and the dark city markers on and beyond the
 * sphere's projected edge.
 */
export function analyzeGlobePixels(image: RgbaImage): GlobePixelStats {
  const { data, height, width } = image;
  const centerX = width / 2;
  const centerY = height / 2;
  const expectedRadius = (SPHERE_RADIUS_SHARE * Math.min(width, height)) / 2;
  const margin = Math.max(2, expectedRadius * EDGE_MARGIN_SHARE);
  const inkMask = new Uint8Array(width * height);

  let sphereCount = 0;
  let paleCount = 0;
  let mapDotPixels = 0;
  let markerInkOnSphere = 0;
  let markerInkOutsideSphere = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = y * width + x;
      const index = pixel * 4;
      const distance = Math.hypot(x + 0.5 - centerX, y + 0.5 - centerY);
      const alpha = channel(data, index + 3);
      const isOpaque = alpha >= OPAQUE_ALPHA;
      const luminance = luminanceAt(data, index);
      const isInk = isOpaque && luminance < INK_LUMINANCE;
      if (isInk) inkMask[pixel] = 1;

      if (distance <= expectedRadius - margin) {
        sphereCount += 1;
        if (alpha >= SPHERE_ALPHA && luminance >= PALE_LUMINANCE) {
          paleCount += 1;
        } else if (isInk) {
          markerInkOnSphere += 1;
        } else if (isOpaque && luminance < DOT_LUMINANCE) {
          mapDotPixels += 1;
        }
      } else if (distance >= expectedRadius + margin && isInk) {
        markerInkOutsideSphere += 1;
      }
    }
  }

  return {
    drawnSphere: findDrawnSphere(image),
    expectedRadius,
    largestMarkerBlob: largestBlobArea({ height, mask: inkMask, width }),
    mapDotPixels,
    markerInkOnSphere,
    markerInkOutsideSphere,
    paleSphereShare: sphereCount === 0 ? 0 : paleCount / sphereCount,
  };
}

type FrameControl = {
  drawCalls: () => number;
  frames: () => number;
  programsCreated: () => number;
  sizeObservers: () => number;
  step: (count: number) => void;
};

type WindowWithFrameControl = Window & {
  __globeFrameControl: FrameControl;
};

/**
 * Runs in the page before its scripts: holds every animation frame until the
 * test steps it, and counts WebGL draw calls. The globe turns by
 * `PHI_PER_FRAME` on each stepped frame, so the test sets its rotation
 * without touching the product's live rotation.
 */
export const installFrameControl = () => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let nextHandle = 1;
  let frames = 0;
  let drawCalls = 0;
  let programsCreated = 0;
  let timestamp = performance.now();

  globalThis.requestAnimationFrame = (callback) => {
    const handle = nextHandle;
    nextHandle += 1;
    callbacks.set(handle, callback);
    return handle;
  };
  globalThis.cancelAnimationFrame = (handle) => {
    callbacks.delete(handle);
  };

  const observing = new Set<ResizeObserver>();
  const NativeResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class extends NativeResizeObserver {
    override observe(...args: Parameters<ResizeObserver["observe"]>) {
      observing.add(this);
      super.observe(...args);
    }
    override disconnect() {
      observing.delete(this);
      super.disconnect();
    }
  };

  for (const prototype of [
    WebGLRenderingContext.prototype,
    WebGL2RenderingContext.prototype,
  ]) {
    for (const name of ["drawArrays", "drawElements"] as const) {
      const original = prototype[name] as (...args: unknown[]) => void;
      Object.defineProperty(prototype, name, {
        configurable: true,
        value(this: unknown, ...args: unknown[]) {
          drawCalls += 1;
          original.apply(this, args);
        },
      });
    }
    const createProgram = Reflect.get(prototype, "createProgram") as (
      this: WebGLRenderingContext,
    ) => WebGLProgram | null;
    Object.defineProperty(prototype, "createProgram", {
      configurable: true,
      value(this: WebGLRenderingContext) {
        programsCreated += 1;
        return createProgram.call(this);
      },
    });
  }

  const control: FrameControl = {
    drawCalls: () => drawCalls,
    frames: () => frames,
    programsCreated: () => programsCreated,
    sizeObservers: () => observing.size,
    step: (count) => {
      for (let frame = 0; frame < count; frame += 1) {
        const due = [...callbacks.values()];
        callbacks.clear();
        timestamp += 1000 / 60;
        for (const callback of due) callback(timestamp);
        frames += 1;
      }
    },
  };
  (globalThis as unknown as WindowWithFrameControl).__globeFrameControl =
    control;
};

export type GlobeCanvasReadback = {
  canvasBuffer: { height: number; width: number };
  drawCalls: number;
  frames: number;
  png: string;
  programsCreated: number;
  rgba: string;
  sizeObservers: number;
};

/**
 * Steps the held animation frames, then copies the globe's WebGL canvas and
 * the marker canvas above it in the same task, before the browser clears the
 * WebGL drawing buffer.
 */
export const stepAndReadGlobe = (page: Page, frames: number) =>
  page.evaluate((count): GlobeCanvasReadback => {
    const control = (window as unknown as WindowWithFrameControl)
      .__globeFrameControl;
    control.step(count);
    const layers = [
      ...document.querySelectorAll<HTMLCanvasElement>("main canvas"),
    ];
    const [canvas] = layers;
    if (!canvas) throw new Error("The globe's canvas is missing.");
    const copy = document.createElement("canvas");
    copy.width = canvas.width;
    copy.height = canvas.height;
    const context = copy.getContext("2d");
    if (!context) throw new Error("No 2D context to read the globe into.");
    for (const layer of layers) context.drawImage(layer, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    let binary = "";
    const chunk = 0x80_00;
    for (let offset = 0; offset < data.length; offset += chunk) {
      binary += String.fromCharCode(...data.subarray(offset, offset + chunk));
    }
    return {
      canvasBuffer: { height: canvas.height, width: canvas.width },
      drawCalls: control.drawCalls(),
      frames: control.frames(),
      png: copy.toDataURL("image/png"),
      programsCreated: control.programsCreated(),
      rgba: btoa(binary),
      sizeObservers: control.sizeObservers(),
    };
  }, frames);

/**
 * Steps the held animation frames without reading the canvases, for a hidden
 * globe whose canvases may have no pixels to read.
 */
export const stepGlobe = (page: Page, frames: number) =>
  page.evaluate((count) => {
    const control = (window as unknown as WindowWithFrameControl)
      .__globeFrameControl;
    control.step(count);
    return {
      drawCalls: control.drawCalls(),
      layers: [
        ...document.querySelectorAll<HTMLCanvasElement>("main canvas"),
      ].map(({ height, width }) => ({ height, width })),
    };
  }, frames);

export const toRgbaImage = (readback: GlobeCanvasReadback): RgbaImage => ({
  data: new Uint8Array(Buffer.from(readback.rgba, "base64")),
  height: readback.canvasBuffer.height,
  width: readback.canvasBuffer.width,
});

export const pngBuffer = (readback: GlobeCanvasReadback) =>
  Buffer.from(readback.png.replace(/^data:image\/png;base64,/, ""), "base64");

/** Steps frames until the globe stands at `phi`, counted from its creation. */
export const framesUntilPhi = ({
  currentFrames,
  phi,
}: {
  currentFrames: number;
  phi: number;
}) => Math.max(0, Math.round(phi / PHI_PER_FRAME) - currentFrames);

/**
 * The WebGL renderer behind the page, from a fresh context. Software
 * renderers like SwiftShader don't count as proof of how a real GPU draws.
 */
export const readWebGlRenderer = (page: Page) =>
  page.evaluate(() => {
    const context = document.createElement("canvas").getContext("webgl2");
    if (!context) return { renderer: null, vendor: null };
    const info = context.getExtension("WEBGL_debug_renderer_info");
    return {
      renderer: info
        ? String(context.getParameter(info.UNMASKED_RENDERER_WEBGL))
        : String(context.getParameter(context.RENDERER)),
      vendor: info
        ? String(context.getParameter(info.UNMASKED_VENDOR_WEBGL))
        : String(context.getParameter(context.VENDOR)),
    };
  });

export const isSoftwareRenderer = (renderer: string | null) =>
  renderer === null || /swiftshader|llvmpipe|softpipe|software/i.test(renderer);

export type LayoutBox = { height: number; width: number; x: number; y: number };

export type GlobeLayout = {
  canvas: LayoutBox | null;
  canvasBuffer: { height: number; width: number } | null;
  clip: LayoutBox | null;
  form: LayoutBox | null;
  panel: LayoutBox | null;
  panelVisible: boolean;
  quote: LayoutBox | null;
  sphere: LayoutBox | null;
  viewport: { height: number; width: number };
};

/**
 * Measures the onboarding panel, the globe's canvas and its projected sphere
 * in CSS pixels, and the area the panel's overflow clipping leaves visible.
 */
export const measureGlobeLayout = (page: Page) =>
  page.evaluate((radiusShare): GlobeLayout => {
    const box = (element: Element | null): LayoutBox | null => {
      if (!element) return null;
      const { height, width, x, y } = element.getBoundingClientRect();
      return { height, width, x, y };
    };
    const canvas = document.querySelector<HTMLCanvasElement>("main canvas");
    const panel = document.querySelector("main > div");
    const panelVisible = panel
      ? getComputedStyle(panel).display !== "none"
      : false;
    const canvasBox = box(canvas);
    let clip: LayoutBox | null = {
      height: window.innerHeight,
      width: window.innerWidth,
      x: 0,
      y: 0,
    };
    for (
      let element = canvas?.parentElement ?? null;
      element && clip;
      element = element.parentElement
    ) {
      if (getComputedStyle(element).overflow === "visible") continue;
      const rect = element.getBoundingClientRect();
      const left = Math.max(clip.x, rect.x);
      const top = Math.max(clip.y, rect.y);
      const right = Math.min(clip.x + clip.width, rect.right);
      const bottom = Math.min(clip.y + clip.height, rect.bottom);
      clip =
        right > left && bottom > top
          ? { height: bottom - top, width: right - left, x: left, y: top }
          : null;
    }
    const sphere =
      canvasBox && canvasBox.width > 0
        ? {
            height: canvasBox.height * radiusShare,
            width: canvasBox.width * radiusShare,
            x: canvasBox.x + (canvasBox.width * (1 - radiusShare)) / 2,
            y: canvasBox.y + (canvasBox.height * (1 - radiusShare)) / 2,
          }
        : null;
    return {
      canvas: canvasBox,
      canvasBuffer: canvas
        ? { height: canvas.height, width: canvas.width }
        : null,
      clip,
      form: box(document.querySelector("form")),
      panel: box(panel),
      panelVisible,
      quote: box(panel?.querySelector("blockquote") ?? null),
      sphere,
      viewport: { height: window.innerHeight, width: window.innerWidth },
    };
  }, SPHERE_RADIUS_SHARE);

/** The parts of `inner` outside `outer`, in CSS pixels per side. */
export const overflowBeyond = ({
  inner,
  outer,
}: {
  inner: LayoutBox;
  outer: LayoutBox;
}) => ({
  bottom: Math.max(0, inner.y + inner.height - (outer.y + outer.height)),
  left: Math.max(0, outer.x - inner.x),
  right: Math.max(0, inner.x + inner.width - (outer.x + outer.width)),
  top: Math.max(0, outer.y - inner.y),
});

/**
 * Counts the window's listeners of an event type through the DevTools
 * protocol, including anonymous ones a library added and never removed.
 */
export const countWindowListeners = async (page: Page, type: string) => {
  const session = await page.context().newCDPSession(page);
  try {
    const { result } = await session.send("Runtime.evaluate", {
      expression: "window",
    });
    if (!result.objectId) throw new Error("No handle for the window.");
    const { listeners } = await session.send("DOMDebugger.getEventListeners", {
      objectId: result.objectId,
    });
    return listeners.filter((listener) => listener.type === type).length;
  } finally {
    await session.detach();
  }
};
