import { describe, expect, test } from "vitest";

import {
  GLOW_EDGE_SHARE,
  glowStrength,
  glowTopUp,
  SPHERE_RADIUS_SHARE,
  snapToMapDot,
  toGlobeMarkers,
  toGlobePoint,
  toMarkerSprites,
} from "./globe-overlay";

const MAP_SAMPLES = 8000;
const SIZE = 600;
const SPHERE_RADIUS = 240;

const spritesFor = ({
  location,
  phi = 0,
  theta = 0,
}: {
  location: [number, number];
  phi?: number;
  theta?: number;
}) =>
  toMarkerSprites({
    diffuse: 0.4,
    height: SIZE,
    mapBrightness: 1.2,
    markerColor: [0, 0, 0],
    markers: [{ color: undefined, point: toGlobePoint(location), size: 0.1 }],
    rotation: { phi, theta },
    width: SIZE,
  });

describe("toMarkerSprites", () => {
  test("given: a marker facing the viewer, should: draw it at the sphere's centre at full strength", () => {
    const [sprite] = spritesFor({ location: [0, -90] });

    expect(sprite?.x).toBeCloseTo(SIZE / 2);
    expect(sprite?.y).toBeCloseTo(SIZE / 2);
    expect(sprite?.facing).toBeCloseTo(1);
    expect(sprite?.strength).toBeCloseTo(1.2);
    expect(sprite?.radius).toBeCloseTo(0.05 * SPHERE_RADIUS);
  });

  test("given: a marker on the far side, should: draw nothing", () => {
    expect(spritesFor({ location: [0, 90] })).toEqual([]);
  });

  test("given: the globe turned by half a turn, should: bring the far side to the front", () => {
    const [sprite] = spritesFor({ location: [0, 90], phi: Math.PI });

    expect(sprite?.x).toBeCloseTo(SIZE / 2);
    expect(sprite?.facing).toBeCloseTo(1);
  });

  test("given: a marker near the sphere's edge, should: place it inside the edge, foreshortened and dimmed", () => {
    const [sprite] = spritesFor({ location: [0, -10] });
    const facing = Math.cos((80 * Math.PI) / 180);

    expect(sprite?.x).toBeCloseTo(
      SIZE / 2 + SPHERE_RADIUS * Math.sin((80 * Math.PI) / 180),
    );
    expect(sprite?.y).toBeCloseTo(SIZE / 2);
    expect(sprite?.facing).toBeCloseTo(facing);
    expect(sprite?.strength).toBeCloseTo(facing ** 0.4 * 1.2);
  });

  test("given: the globe tilted towards the viewer, should: move a northern marker down to the centre", () => {
    const [sprite] = spritesFor({ location: [30, -90], theta: Math.PI / 6 });

    expect(sprite?.x).toBeCloseTo(SIZE / 2);
    expect(sprite?.y).toBeCloseTo(SIZE / 2);
  });
});

describe("toGlobeMarkers", () => {
  test("given: a city, should: centre its marker on the nearest map dot", () => {
    const point = toGlobePoint([47.3769, 8.5417]);
    const [marker] = toGlobeMarkers(
      [{ location: [47.3769, 8.5417], size: 0.05 }],
      MAP_SAMPLES,
    );
    const offset = Math.hypot(
      ...(marker?.point ?? [0, 0, 0]).map(
        (value, index) => value - (point[index] ?? 0),
      ),
    );

    expect(marker?.point).toEqual(snapToMapDot(point, MAP_SAMPLES));
    expect(Math.hypot(...(marker?.point ?? []))).toBeCloseTo(1);
    expect(offset).toBeLessThan(Math.sqrt((4 * Math.PI) / MAP_SAMPLES));
  });

  test("given: the talent map's 73 cities, should: keep every marker in order", () => {
    const markers = Array.from({ length: 73 }, (_, index) => ({
      location: [0, index] as [number, number],
      size: index,
    }));

    expect(
      toGlobeMarkers(markers, MAP_SAMPLES).map(({ size }) => size),
    ).toEqual(Array.from({ length: 73 }, (_, index) => index));
  });
});

describe("glowTopUp", () => {
  test("given: cobe 2's glow below at its squared strength, should: show the glow at its intended strength", () => {
    for (const distance of [0.8, 0.82, 0.85, 0.88, 0.91]) {
      const strength = glowStrength(distance);
      const topUp = glowTopUp(strength);

      expect(topUp + (1 - topUp) * strength ** 2).toBeCloseTo(strength);
    }
  });

  test("given: the sphere's edge and the glow's outer edge, should: run from full strength to none", () => {
    expect(glowStrength(SPHERE_RADIUS_SHARE)).toBe(1);
    expect(glowTopUp(glowStrength(SPHERE_RADIUS_SHARE))).toBe(0.5);
    expect(glowStrength(GLOW_EDGE_SHARE)).toBeCloseTo(0);
    expect(glowStrength(1)).toBe(0);
  });
});
