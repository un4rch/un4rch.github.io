// The car and the truck of the bachelor's thesis scene, in metres: x right, y up, z forward.
// The truck starts at z = 0 (its rear); the car, at its rear bumper.
type Vec = [number, number, number];

/** Kind of particle in the shader (aProp.w). */
export const KIND = { road: 0, truckLine: 1, truckFace: 2, red: 3, carLine: 4, carFace: 5, carRed: 6 } as const;

export const TRUCK = { half: 1.27, low: 1.0, high: 3.8, long: 9.5 };
const CAR = { half: 0.9, roof: 0.66 };
/** Side of the car: z, y and half width. */
const PROFILE: Vec[] = [
  [0.02, 0.5, CAR.half],
  [0.0, 0.92, CAR.half],
  [0.75, 1.02, CAR.half * 0.97],
  [1.5, 1.42, CAR.roof],
  [2.6, 1.42, CAR.roof],
  [3.45, 1.0, CAR.half * 0.95],
  [4.3, 0.84, CAR.half * 0.9],
  [4.42, 0.5, CAR.half * 0.88],
  [4.3, 0.28, CAR.half],
  [0.12, 0.28, CAR.half],
];

type Pick = (random: () => number) => Vec;
interface Part {
  kind: number;
  weight: number;
  at: Pick;
}

const mix = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const size = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const line = (kind: number, a: Vec, b: Vec, density = 1): Part => ({
  kind,
  weight: size(a, b) * density,
  at: (r) => mix(a, b, r()),
});
const face = (kind: number, a: Vec, b: Vec, c: Vec, d: Vec, density: number): Part => ({
  kind,
  weight: size(a, b) * size(b, c) * density,
  at: (r) => mix(mix(a, b, r()), mix(d, c, r()), r()),
});
const wheel = (kind: number, x: number, y: number, z: number, radius: number, density = 1): Part => ({
  kind,
  weight: radius * 6.3 * density,
  at: (r) => {
    const a = r() * Math.PI * 2;
    const k = radius * (r() < 0.7 ? 1 : 0.55);
    return [x, y + Math.sin(a) * k, z + Math.cos(a) * k];
  },
});

function truckParts(): Part[] {
  const { half: w, low, high, long } = TRUCK;
  const L = KIND.truckLine;
  const F = KIND.truckFace;
  const parts: Part[] = [];
  const box = (x: number, y0: number, y1: number, z0: number, z1: number, density: number): void => {
    for (const s of [-x, x]) {
      parts.push(line(L, [s, y0, z0], [s, y1, z0], density), line(L, [s, y0, z1], [s, y1, z1], density * 0.5));
      for (const y of [y0, y1]) parts.push(line(L, [s, y, z0], [s, y, z1], density * 0.5));
    }
    for (const y of [y0, y1]) parts.push(line(L, [-x, y, z0], [x, y, z0], density), line(L, [-x, y, z1], [x, y, z1], density * 0.4));
  };
  box(w, low, high, 0, long, 3.2);
  box(w * 0.94, 0.6, 3.1, long + 0.45, long + 2.4, 1);
  // Doors of the rear: seam, inner frames and lock bars
  parts.push(line(L, [0, low, 0], [0, high, 0], 2.4));
  for (const s of [-1, 1]) {
    parts.push(
      line(L, [s * 0.45, low + 0.1, 0], [s * 0.45, high - 0.1, 0], 0.9),
      line(L, [s * 0.86, low + 0.1, 0], [s * 0.86, high - 0.1, 0], 0.9),
      line(L, [s * w, 0.52, 0.1], [s * 0.1, 0.52, 0.1], 1.6),
      face(KIND.red, [s * 0.78, 0.68, -0.02], [s * 1.18, 0.68, -0.02], [s * 1.18, 0.86, -0.02], [s * 0.78, 0.86, -0.02], 60),
      face(F, [s * w, low, 0], [s * w, low, long], [s * w, high, long], [s * w, high, 0], 0.32),
    );
    for (const z of [1.1, 2.3, long + 1.4]) parts.push(wheel(L, s * (w - 0.05), 0.5, z, 0.5, 1.5));
  }
  parts.push(
    face(F, [-w, low, 0], [w, low, 0], [w, high, 0], [-w, high, 0], 4.2),
    face(F, [-w, high, 0], [w, high, 0], [w, high, long], [-w, high, long], 0.25),
  );
  return parts;
}

const side = ([z, y, half]: Vec, s: number): Vec => [half * s, y, z];

function carParts(): Part[] {
  const L = KIND.carLine;
  const parts: Part[] = [];
  PROFILE.forEach((p, i) => {
    const next = PROFILE[(i + 1) % PROFILE.length];
    for (const s of [-1, 1]) parts.push(line(L, side(p, s), side(next, s), 3));
    if (i < 8) {
      parts.push(line(L, side(p, -1), side(p, 1), 2.2));
      if (i < 7) parts.push(face(KIND.carFace, side(p, -1), side(p, 1), side(next, 1), side(next, -1), 1.6));
    }
  });
  for (const s of [-1, 1]) {
    // Belt line, pillar and wheels
    parts.push(
      line(L, side(PROFILE[2], s), side(PROFILE[5], s), 2),
      line(L, [s * CAR.roof, 1.42, 2.05], [s * CAR.half * 0.96, 1.01, 2.05], 2),
      face(KIND.carRed, [s * 0.52, 0.7, -0.03], [s * 0.86, 0.7, -0.03], [s * 0.86, 0.86, -0.03], [s * 0.52, 0.86, -0.03], 90),
    );
    for (const z of [0.85, 3.5]) parts.push(wheel(L, s * CAR.half, 0.33, z, 0.33, 3.2));
  }
  return parts;
}

/** x, y, z and kind per particle; the ones left at 0 are the road. */
export function vehicleParticles(count: number, truckShare: number, carShare: number, random: () => number): Float32Array {
  const out = new Float32Array(count * 4);
  const picker = (parts: Part[]) => {
    const total = parts.reduce((sum, p) => sum + p.weight, 0);
    return (): Part => {
      let left = random() * total;
      return parts.find((p) => (left -= p.weight) <= 0) ?? parts[0];
    };
  };
  const truck = picker(truckParts());
  const car = picker(carParts());
  for (let i = 0; i < count; i++) {
    const r = random();
    const part = r < truckShare ? truck() : r < truckShare + carShare ? car() : null;
    if (part) out.set([...part.at(random), part.kind], i * 4);
  }
  return out;
}

/** Dark bodies that hide the road behind them. x, y, z and 0 for the truck or 1 for the car. */
export function vehicleSolids(): Float32Array {
  const out: number[] = [];
  const quad = (a: Vec, b: Vec, c: Vec, d: Vec, id: number): void => {
    for (const p of [a, b, c, a, c, d]) out.push(...p, id);
  };
  const box = (w: number, y0: number, y1: number, z0: number, z1: number, id: number): void => {
    quad([-w, y0, z0], [w, y0, z0], [w, y1, z0], [-w, y1, z0], id);
    quad([-w, y0, z1], [w, y0, z1], [w, y1, z1], [-w, y1, z1], id);
    for (const s of [-w, w]) quad([s, y0, z0], [s, y0, z1], [s, y1, z1], [s, y1, z0], id);
    for (const y of [y0, y1]) quad([-w, y, z0], [w, y, z0], [w, y, z1], [-w, y, z1], id);
  };
  const { half, low, high, long } = TRUCK;
  box(half - 0.03, low + 0.03, high - 0.03, 0.03, long - 0.03, 0);
  box(half - 0.12, 0.1, low, 0.4, long + 2.3, 0);
  box(half * 0.94 - 0.03, 0.62, 3.07, long + 0.48, long + 2.37, 0);
  const k = 0.97;
  PROFILE.forEach((p, i) => {
    const next = PROFILE[(i + 1) % PROFILE.length];
    const shrink = (v: Vec): Vec => [v[0] * k, 0.85 + (v[1] - 0.85) * k, 2.2 + (v[2] - 2.2) * k];
    quad(shrink(side(p, -1)), shrink(side(p, 1)), shrink(side(next, 1)), shrink(side(next, -1)), 1);
    for (const s of [-1, 1]) {
      const middle: Vec = [0.8 * s, 0.75, 2.2];
      for (const v of [middle, shrink(side(p, s)), shrink(side(next, s))]) out.push(...v, 1);
    }
  });
  return new Float32Array(out);
}
