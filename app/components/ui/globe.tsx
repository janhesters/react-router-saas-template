/* The numbers are random numbers, there is no good description for the numbers. */
import type { COBEOptions } from "cobe";
import createGlobe from "cobe";
import { useSpring } from "motion/react";
import { useCallback, useEffect, useMemo, useRef } from "react";

import {
  drawGlobeOverlay,
  toGlobeMarkers,
  toMarkerSprites,
} from "./globe-overlay";
import { REDUCED_MOTION_QUERY } from "~/hooks/use-prefers-reduced-motion";
import { cn } from "~/lib/utils";

const MOVEMENT_DAMPING = 1400;

/** How far the globe turns on each animation frame, in radians. */
export const PHI_PER_FRAME = 0.005;

const GLOBE_CONFIG: COBEOptions = {
  baseColor: [1, 1, 1],
  dark: 0,
  devicePixelRatio: 1,
  diffuse: 0.4,
  glowColor: [1, 1, 1],
  height: 800,
  mapBrightness: 1.2,
  mapSamples: 8000,
  markerColor: [10 / 255, 10 / 255, 10 / 255],
  markers: [
    { location: [14.5995, 120.9842], size: 0.03 },
    { location: [19.076, 72.8777], size: 0.1 },
    { location: [23.8103, 90.4125], size: 0.05 },
    { location: [30.0444, 31.2357], size: 0.07 },
    { location: [39.9042, 116.4074], size: 0.08 },
    { location: [-23.5505, -46.6333], size: 0.1 },
    { location: [19.4326, -99.1332], size: 0.1 },
    { location: [40.7128, -74.006], size: 0.1 },
    { location: [34.6937, 135.5022], size: 0.05 },
    { location: [41.0082, 28.9784], size: 0.06 },
  ],
  phi: 0,
  theta: 0.3,
  width: 800,
};

const REVEALED = "1";

/**
 * A rotating globe drawn by cobe's WebGL renderer, with its city markers and
 * the outer part of its glow painted on a 2D canvas above it.
 *
 * One animation frame loop draws both canvases. It passes cobe a size only
 * when the canvas's size changed, because cobe clears the canvas whenever it
 * gets one. While the globe has no size, such as when its panel is hidden,
 * both canvases give up their pixels and the loop stops until a size comes
 * back. Both canvases fade in together once a drawn frame was painted.
 *
 * With the browser's reduced-motion setting on, the globe turns only while
 * the user drags it, by as far as the pointer moved, and stays at the angle
 * they leave it at.
 */
export function Globe({
  className,
  config,
}: {
  className?: string;
  config?: Partial<COBEOptions>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const phi = useRef(0);
  const pointerStart = useRef<number | null>(null);
  const lastPointer = useRef<number | null>(null);
  const dragTarget = useRef(0);
  const drawnDragRotation = useRef(0);
  const isReducedMotion = useRef(false);
  const reducedMotionPreference = useRef<MediaQueryList | null>(null);

  const mergedConfig: COBEOptions = useMemo(
    () => ({
      ...GLOBE_CONFIG,
      ...config,
    }),
    [config],
  );

  const { mapSamples, markers } = mergedConfig;
  const globeMarkers = useMemo(
    () => toGlobeMarkers(markers ?? [], mapSamples),
    [mapSamples, markers],
  );

  const dragRotation = useSpring(0, {
    damping: 30,
    mass: 1,
    stiffness: 100,
  });

  const syncReducedMotion = useCallback(() => {
    const isReduced = reducedMotionPreference.current?.matches ?? false;
    if (isReduced && !isReducedMotion.current) {
      dragTarget.current = drawnDragRotation.current;
      dragRotation.jump(drawnDragRotation.current);
    }
    isReducedMotion.current = isReduced;
    return isReduced;
  }, [dragRotation]);

  const updatePointerInteraction = (value: number | null) => {
    pointerStart.current = value;
    lastPointer.current = value;
    if (canvasRef.current) {
      canvasRef.current.style.cursor = value === null ? "grab" : "grabbing";
    }
  };

  const updateMovement = (clientX: number) => {
    if (pointerStart.current === null) return;
    const previous = lastPointer.current ?? pointerStart.current;
    lastPointer.current = clientX;
    if (syncReducedMotion()) {
      dragTarget.current += (clientX - previous) / MOVEMENT_DAMPING;
      dragRotation.jump(dragTarget.current);
    } else {
      dragTarget.current += (clientX - pointerStart.current) / MOVEMENT_DAMPING;
      dragRotation.set(dragTarget.current);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    const overlayContext = overlay?.getContext("2d");
    if (!canvas || !overlay || !overlayContext) return;

    const host = canvas.parentElement;
    let targetSize = Math.round(canvas.getBoundingClientRect().width);
    const globe = createGlobe(canvas, {
      ...mergedConfig,
      height: targetSize,
      markers: [],
      width: targetSize,
    });
    // cobe 2 wraps the canvas in a div of its own only once its WebGL
    // renderer is set up, and leaves the div on destroy. Without WebGL it
    // returns no-ops before that, so nothing is drawn or revealed.
    const wrapper = canvas.parentElement === host ? null : canvas.parentElement;
    if (!wrapper) {
      globe.destroy();
      return;
    }

    reducedMotionPreference.current = window.matchMedia(REDUCED_MOTION_QUERY);
    syncReducedMotion();

    let drawnSize = targetSize;
    let frame: number | null = null;
    let paintedFrames = 0;

    const releasePixels = () => {
      for (const layer of [canvas, overlay]) {
        if (layer.width !== 0) layer.width = 0;
        if (layer.height !== 0) layer.height = 0;
      }
      drawnSize = 0;
    };

    const render = () => {
      frame = null;
      if (targetSize === 0) {
        releasePixels();
        return;
      }
      frame = requestAnimationFrame(render);

      if (paintedFrames === 1) {
        canvas.style.opacity = REVEALED;
        overlay.style.opacity = REVEALED;
      }
      if (!syncReducedMotion() && pointerStart.current === null) {
        phi.current += PHI_PER_FRAME;
      }
      drawnDragRotation.current = dragRotation.get();
      const rotation = {
        phi: phi.current + drawnDragRotation.current,
        theta: mergedConfig.theta,
      };
      globe.update(
        targetSize === drawnSize
          ? rotation
          : { ...rotation, height: targetSize, width: targetSize },
      );
      drawnSize = targetSize;

      if (overlay.width !== canvas.width) overlay.width = canvas.width;
      if (overlay.height !== canvas.height) overlay.height = canvas.height;
      drawGlobeOverlay(overlayContext, {
        glowColor: mergedConfig.glowColor,
        sprites: toMarkerSprites({
          diffuse: mergedConfig.diffuse,
          height: canvas.height,
          mapBrightness: mergedConfig.mapBrightness,
          markerColor: mergedConfig.markerColor,
          markers: globeMarkers,
          rotation,
          width: canvas.width,
        }),
      });
      paintedFrames += 1;
    };

    const start = () => {
      if (frame === null) frame = requestAnimationFrame(render);
    };

    const sizeObserver = new ResizeObserver(([entry]) => {
      if (!entry) return;
      targetSize = Math.round(entry.contentRect.width);
      start();
    });
    sizeObserver.observe(canvas);
    start();

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      sizeObserver.disconnect();
      reducedMotionPreference.current = null;
      isReducedMotion.current = false;
      globe.destroy();
      wrapper.replaceWith(canvas);
      canvas.style.opacity = "";
      overlay.style.opacity = "";
    };
  }, [dragRotation, globeMarkers, mergedConfig, syncReducedMotion]);

  return (
    <div
      className={cn(
        "absolute inset-0 mx-auto aspect-square w-full max-w-[600px]",
        className,
      )}
    >
      <canvas
        className="size-full opacity-0 transition-opacity duration-500 contain-[layout_paint_size]"
        onMouseMove={(e) => updateMovement(e.clientX)}
        onPointerDown={(e) => updatePointerInteraction(e.clientX)}
        onPointerOut={() => updatePointerInteraction(null)}
        onPointerUp={() => updatePointerInteraction(null)}
        onTouchMove={(e) =>
          e.touches[0] && updateMovement(e.touches[0].clientX)
        }
        ref={canvasRef}
      />
      <canvas
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 size-full opacity-0 transition-opacity duration-500"
        ref={overlayRef}
      />
    </div>
  );
}
