// Skills: a landscape with one peak per area, drawn with contour lines as in a map. Units are metres
// of the scene, as in the road: x to the right, y up, z forward.

type Vec = [number, number, number];

interface Peak {
  x: number;
  z: number;
  high: number;
  wide: number;
  /** Where the camera stands: angle around the peak, 0 in front. */
  turn: number;
}
/** Same order as `skills` in profile.ts. */
export const PEAKS: Peak[] = [
  { x: 4.6, z: -3.2, high: 5.4, wide: 2.5, turn: -0.42 },
  { x: -4.4, z: -1.2, high: 5, wide: 2.6, turn: 0.38 },
  { x: 3.6, z: 6.2, high: 4.6, wide: 2.4, turn: -0.25 },
  { x: -4.8, z: 7.4, high: 4.1, wide: 2.3, turn: 0.3 },
];
/** Half the side of the terrain, and its middle. */
const HALF = 14;
const MIDDLE = 2;
/** Metres between contour lines. */
const STEP = 0.36;
const CELLS = 150;

function rise(x: number, z: number): number {
  let y = 0.32 * Math.sin(0.55 * x + 1) * Math.cos(0.5 * z) + 0.2 * Math.sin(1.1 * x - 0.7 * z) + 0.14 * Math.cos(1.6 * z + 0.9 * x);
  for (const [i, p] of PEAKS.entries()) {
    const [dx, dz] = [x - p.x, z - p.z];
    const r = Math.hypot(dx, dz);
    const angle = Math.atan2(dz, dx);
    // Ridges, softer near the top
    const ridge = 1 + 0.2 * Math.min(1, r / 1.6) * (Math.cos(4 * angle + i * 1.9 + r * 0.5) + 0.5 * Math.cos(7 * angle - i + r * 0.8));
    y += p.high * Math.exp(-(r * r) / (2 * p.wide * p.wide)) * ridge;
  }
  return y;
}

let grid: Float32Array | null = null;
/** Height, read from a grid. */
export function heightAt(x: number, z: number): number {
  if (!grid) {
    grid = new Float32Array((CELLS + 1) ** 2);
    for (let j = 0; j <= CELLS; j++)
      for (let i = 0; i <= CELLS; i++)
        grid[j * (CELLS + 1) + i] = rise((i / CELLS - 0.5) * 2 * HALF, MIDDLE + (j / CELLS - 0.5) * 2 * HALF);
  }
  const u = Math.max(0, Math.min(CELLS - 0.001, (x / (2 * HALF) + 0.5) * CELLS));
  const v = Math.max(0, Math.min(CELLS - 0.001, ((z - MIDDLE) / (2 * HALF) + 0.5) * CELLS));
  const [i, j] = [Math.floor(u), Math.floor(v)];
  const [fu, fv] = [u - i, v - j];
  const at = j * (CELLS + 1) + i;
  return (
    (grid[at] * (1 - fu) + grid[at + 1] * fu) * (1 - fv) + (grid[at + CELLS + 1] * (1 - fu) + grid[at + CELLS + 2] * fu) * fv
  );
}
function slopeAt(x: number, z: number): [number, number] {
  const e = 0.1;
  return [(heightAt(x + e, z) - heightAt(x - e, z)) / (2 * e), (heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e)];
}

/** x, y, z and light per particle: most of them on contour lines, the rest loose, as the shading of a map. */
export function terrainParticles(count: number, random: () => number): Float32Array {
  const out = new Float32Array(count * 4);
  for (let n = 0; n < count; n++) {
    let x = 0;
    let z = 0;
    let slope: [number, number] = [0, 0];
    // More where it is steep, since the lines are closer there
    for (let k = 0; k < 9; k++) {
      x = (random() - 0.5) * 2 * HALF;
      z = MIDDLE + (random() - 0.5) * 2 * HALF;
      slope = slopeAt(x, z);
      if (random() < 0.04 + 0.6 * Math.hypot(...slope)) break;
    }
    // Lit from the left and above
    const facing = (-0.62 * -slope[0] + 0.55 + 0.4 * -slope[1]) / Math.hypot(1, ...slope);
    let light = 0.07 + 0.42 * Math.max(0, facing);
    if (random() < 0.66) {
      const level = Math.round(heightAt(x, z) / STEP);
      for (let k = 0; k < 4; k++) {
        const off = heightAt(x, z) - level * STEP;
        const g = slopeAt(x, z);
        const by = off / Math.max(0.05, g[0] * g[0] + g[1] * g[1]);
        const limit = 0.35 / Math.max(0.35, Math.hypot(g[0] * by, g[1] * by));
        x -= g[0] * by * limit;
        z -= g[1] * by * limit;
      }
      // Every fifth line is brighter, as in maps
      const missed = Math.abs(heightAt(x, z) - level * STEP) > 0.03;
      light = missed ? 0.08 : level % 5 === 0 ? 1 : 0.55;
    }
    out.set([x, heightAt(x, z), z, light], n * 4);
  }
  return out;
}

/** Triangles of the ground (x, y, z, 0), which hide what is behind. */
export function terrainMesh(): Float32Array {
  const side = 100;
  const out: number[] = [];
  const at = (i: number, j: number): number[] => {
    const x = (i / side - 0.5) * 2 * HALF;
    const z = MIDDLE + (j / side - 0.5) * 2 * HALF;
    return [x, heightAt(x, z) - 0.07, z, 0];
  };
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      out.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
  return new Float32Array(out);
}

const smooth = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};

/** Camera at a point of the tour: whole numbers are the peaks. `far` 1 is the view from above. */
export function terrainCamera(tour: number, far: number, turn: number): { at: Vec; look: Vec } {
  const from = Math.max(0, Math.min(PEAKS.length - 1, Math.floor(tour)));
  const to = Math.min(PEAKS.length - 1, from + 1);
  const t = smooth(tour - from);
  const [a, b] = [PEAKS[from], PEAKS[to]];
  const mix = (p: number, q: number): number => p + (q - p) * t;
  const hop = Math.sin(Math.PI * t);
  const look: Vec = [
    mix(a.x, b.x) * (1 - far),
    mix(a.high, b.high) * 0.62 * (1 - 0.35 * hop) * (1 - 0.6 * far),
    mix(a.z, b.z) * (1 - far) + MIDDLE * far,
  ];
  const angle = mix(a.turn, b.turn) + turn;
  const back = 9.2 + 3.4 * hop + 13 * far;
  const lift = 0.36 + 0.1 * hop + 0.24 * far;
  return {
    look,
    at: [
      look[0] + Math.sin(angle) * Math.cos(lift) * back,
      look[1] + Math.sin(lift) * back,
      look[2] - Math.cos(angle) * Math.cos(lift) * back,
    ],
  };
}

/** Places on the slope for `n` signs, in an arc on the side of the camera. */
export function signsAround(index: number, n: number): Vec[] {
  const p = PEAKS[index];
  return Array.from({ length: n }, (_, i) => {
    const outer = i % 2;
    const spread = n > 1 ? (i / (n - 1) - 0.5) * 2 : 0;
    const angle = p.turn + spread * 1.5;
    const r = p.wide * (outer ? 1.32 : 0.74);
    const [x, z] = [p.x + Math.sin(angle) * r, p.z - Math.cos(angle) * r];
    return [x, heightAt(x, z), z];
  });
}
/** The top, for its name. */
export const topOf = (index: number): Vec => {
  const { x, z } = PEAKS[index];
  return [x, heightAt(x, z), z];
};
