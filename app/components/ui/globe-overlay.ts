/* The numbers are cobe's projection and lighting constants. */
import type { Marker } from "cobe";

/**
 * The parts of the globe that cobe 2 draws harder than the intended look,
 * painted on a 2D canvas above cobe's WebGL canvas:
 * - soft, shaded city markers that stay on the sphere, since cobe 2 draws
 *   hard, unshaded discs that can poke past its edge, so the globe passes
 *   cobe no markers;
 * - the rest of the glow around the sphere, since cobe 2 blends it with its
 *   own alpha and so draws it at f² of the intended strength f.
 */

export type Vector3 = readonly [number, number, number];

export type Rotation = { phi: number; theta: number };

export type GlobeMarker = {
  color: Vector3 | undefined;
  /** The marker's centre on the unit sphere, on cobe's nearest map dot. */
  point: Vector3;
  size: number;
};

export type MarkerSprite = {
  /** The screen direction from the sphere's centre to the marker. */
  angle: number;
  color: Vector3;
  /** How far the marker faces the viewer, from 0 at the edge to 1. */
  facing: number;
  /** The radius of the marker's soft core in canvas pixels. */
  radius: number;
  /** The marker's peak opacity, before its soft falloff. */
  strength: number;
  x: number;
  y: number;
};

/** cobe draws the sphere with this share of the canvas's half height. */
export const SPHERE_RADIUS_SHARE = 0.8;

const INVERSE_GOLDEN_RATIO = (Math.sqrt(5) - 1) / 2;

/** cobe's position of a latitude and longitude on its unit sphere. */
export const toGlobePoint = ([latitude, longitude]: readonly [
  number,
  number,
]): Vector3 => {
  const lat = (latitude * Math.PI) / 180;
  const lon = (longitude * Math.PI) / 180 - Math.PI;
  const cosLat = Math.cos(lat);
  return [-cosLat * Math.cos(lon), Math.sin(lat), cosLat * Math.sin(lon)];
};

/** The map dot `index` of cobe's Fibonacci lattice of `samples` dots. */
const mapDot = (index: number, samples: number): Vector3 => {
  const angle = ((index * INVERSE_GOLDEN_RATIO) % 1) * 2 * Math.PI;
  const height = 1 - (2 * index) / samples;
  const ring = Math.sqrt(1 - height * height);
  return [Math.cos(angle) * ring, height, Math.sin(angle) * ring];
};

const squaredDistance = (a: Vector3, b: Vector3) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

const mapDots = (samples: number) =>
  Array.from({ length: samples + 1 }, (_, index) => mapDot(index, samples));

const nearestDot = (point: Vector3, dots: readonly Vector3[]) => {
  let nearest = dots[0] ?? point;
  let best = squaredDistance(point, nearest);
  for (const dot of dots) {
    const distance = squaredDistance(point, dot);
    if (distance < best) {
      best = distance;
      nearest = dot;
    }
  }
  return nearest;
};

/** Moves a point onto the nearest of cobe's map dots. */
export const snapToMapDot = (point: Vector3, samples: number): Vector3 =>
  nearestDot(point, mapDots(samples));

export const toGlobeMarkers = (
  markers: readonly Marker[],
  samples: number,
): GlobeMarker[] => {
  const dots = mapDots(samples);
  return markers.map((marker) => ({
    color: marker.color,
    point: nearestDot(toGlobePoint(marker.location), dots),
    size: marker.size,
  }));
};

/** Turns a point on the globe into view space, as cobe 2 projects it. */
export const toViewPoint = (
  [x, y, z]: Vector3,
  { phi, theta }: Rotation,
): Vector3 => {
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const cosTheta = Math.cos(theta);
  const sinTheta = Math.sin(theta);
  return [
    cosPhi * x + sinPhi * z,
    sinPhi * sinTheta * x + cosTheta * y - cosPhi * sinTheta * z,
    -sinPhi * cosTheta * x + sinTheta * y + cosPhi * cosTheta * z,
  ];
};

/**
 * Where and how strongly each marker on the near side shows. A marker's core is half its size wide on the unit sphere, and the sphere's
 * diffuse light dims it towards the edge.
 */
export const toMarkerSprites = ({
  diffuse,
  height,
  mapBrightness,
  markerColor,
  markers,
  rotation,
  width,
}: {
  diffuse: number;
  height: number;
  mapBrightness: number;
  markerColor: Vector3;
  markers: readonly GlobeMarker[];
  rotation: Rotation;
  width: number;
}): MarkerSprite[] => {
  const sphereRadius = (SPHERE_RADIUS_SHARE * height) / 2;
  return markers.flatMap(({ color, point, size }) => {
    const [x, y, facing] = toViewPoint(point, rotation);
    if (facing <= 0) return [];
    return [
      {
        angle: Math.atan2(-y, x),
        color: color ?? markerColor,
        facing,
        radius: (size / 2) * sphereRadius,
        strength: facing ** diffuse * mapBrightness,
        x: width / 2 + x * sphereRadius,
        y: height / 2 - y * sphereRadius,
      },
    ];
  });
};

const GRADIENT_STOPS = 10;

/** The soft falloff: full at the centre, gone at the core's edge. */
const falloff = (share: number) => {
  const remaining = 1 - share;
  return remaining * remaining * (3 - 2 * remaining);
};

const toCssColor = ([red, green, blue]: Vector3, alpha: number) =>
  `rgb(${Math.round(red * 255)} ${Math.round(green * 255)} ${Math.round(blue * 255)} / ${alpha})`;

/** Where cobe's glow fades out, as a share of the canvas's half height. */
export const GLOW_EDGE_SHARE = Math.sqrt(0.84);

/**
 * cobe's glow strength at a distance from the canvas's centre, in shares of
 * its half height: full at the sphere's edge, gone at `GLOW_EDGE_SHARE`.
 */
export const glowStrength = (distance: number) => {
  const beyondSphere = distance * distance - SPHERE_RADIUS_SHARE ** 2;
  if (beyondSphere <= 0) return 1;
  const reach = Math.sqrt(0.2 / beyondSphere);
  const share = Math.min(1, Math.max(0, (reach / (reach + 1) - 0.5) / 0.5));
  return share * share * (3 - 2 * share);
};

/**
 * The opacity that tops cobe 2's glow of `strength` squared up to `strength`:
 * a layer of opacity a over one of s² shows a + (1 - a)s², which is s for
 * a = s / (1 + s).
 */
export const glowTopUp = (strength: number) => strength / (1 + strength);

const GLOW_STOPS = 32;

const drawGlowTopUp = (
  context: CanvasRenderingContext2D,
  glowColor: Vector3,
) => {
  const { height, width } = context.canvas;
  const halfHeight = height / 2;
  const sphereRadius = SPHERE_RADIUS_SHARE * halfHeight;
  const glowRadius = GLOW_EDGE_SHARE * halfHeight;
  const gradient = context.createRadialGradient(
    width / 2,
    halfHeight,
    sphereRadius,
    width / 2,
    halfHeight,
    glowRadius,
  );
  for (let stop = 0; stop <= GLOW_STOPS; stop += 1) {
    const share = stop / GLOW_STOPS;
    const distance =
      SPHERE_RADIUS_SHARE + share * (GLOW_EDGE_SHARE - SPHERE_RADIUS_SHARE);
    gradient.addColorStop(
      share,
      toCssColor(glowColor, glowTopUp(glowStrength(distance))),
    );
  }
  context.fillStyle = gradient;
  context.beginPath();
  context.rect(0, 0, width, height);
  context.arc(width / 2, halfHeight, sphereRadius, 0, 2 * Math.PI);
  context.fill("evenodd");
};

/**
 * Paints the glow's top-up around the sphere and the sprites, clipped to the
 * sphere, over a cleared canvas.
 */
export const drawGlobeOverlay = (
  context: CanvasRenderingContext2D,
  {
    glowColor,
    sprites,
  }: { glowColor: Vector3; sprites: readonly MarkerSprite[] },
) => {
  const { height, width } = context.canvas;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  if (width === 0 || height === 0) return;
  drawGlowTopUp(context, glowColor);
  if (sprites.length === 0) return;
  context.save();
  context.beginPath();
  context.arc(
    width / 2,
    height / 2,
    (SPHERE_RADIUS_SHARE * height) / 2,
    0,
    2 * Math.PI,
  );
  context.clip();
  for (const sprite of sprites) {
    const gradient = context.createRadialGradient(0, 0, 0, 0, 0, sprite.radius);
    for (let stop = 0; stop <= GRADIENT_STOPS; stop += 1) {
      const share = stop / GRADIENT_STOPS;
      gradient.addColorStop(
        share,
        toCssColor(sprite.color, Math.min(1, falloff(share) * sprite.strength)),
      );
    }
    context.setTransform(1, 0, 0, 1, sprite.x, sprite.y);
    context.rotate(sprite.angle);
    context.scale(sprite.facing, 1);
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(0, 0, sprite.radius, 0, 2 * Math.PI);
    context.fill();
  }
  context.restore();
};
