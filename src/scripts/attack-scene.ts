// Bachelor's thesis 3D scene: a car follows a truck that carries an adversarial patch on its rear.
// The engine grid becomes the road; the vehicles are drawn on top as solid shapes.
type Vec = [number, number, number];
type Project = (p: Vec) => Vec;

interface Frame {
  /** Overall opacity, 0–1. */
  alpha: number;
  /** How much of the patch is on, 0–1. */
  patch: number;
  /** Distance travelled, moves the lane markings. */
  travel: number;
  seen: string;
  missed: string;
  small: boolean;
}

const BLUE = "127,200,255";
const RED = "248,122,122";
const GROUND = 0.24;
const ROAD = { x: 1.45, far: -0.72, near: 0.62, lane: -0.08 };
const LANE_Z = 0.27;
/** Point at `h` over the lane where both vehicles drive. */
const at = (x: number, h: number, z: number): Vec => [x, GROUND - h, z + LANE_Z];

export const roadPoint = (u: number, v: number): Vec => [
  u * ROAD.x,
  GROUND,
  ROAD.far + ((v + 1) / 2) * (ROAD.near - ROAD.far),
];

/** Box whose top can be shorter and narrower than its base. */
interface Solid {
  base: [number, number];
  top: [number, number];
  h: [number, number];
  z: [number, number];
}
const TRUCK_REAR = 0.12;
const CARGO: Solid = { base: [TRUCK_REAR, 0.86], top: [TRUCK_REAR, 0.86], h: [0.1, 0.62], z: [0.2, 0.2] };
const CAB: Solid = { base: [0.89, 1.14], top: [0.89, 1.08], h: [0.07, 0.47], z: [0.18, 0.17] };
const BODY: Solid = { base: [-1.1, -0.46], top: [-1.08, -0.5], h: [0.05, 0.16], z: [0.15, 0.14] };
const CABIN: Solid = { base: [-1.02, -0.62], top: [-0.93, -0.74], h: [0.16, 0.26], z: [0.135, 0.105] };
const CAMERA = at(-0.72, 0.25, 0);

// Faces with outward winding: rear, front, near side, far side, top
const FACES = [
  [3, 0, 4, 7],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [0, 1, 5, 4],
  [4, 5, 6, 7],
];
const SHADES = [[15, 29, 47], [12, 24, 40], [9, 18, 31], [9, 18, 31], [22, 40, 62]];
const DARK = [4, 9, 16];
const corners = ({ base, top, h, z }: Solid): Vec[] =>
  [
    { x: base, y: h[0], w: z[0] },
    { x: top, y: h[1], w: z[1] },
  ].flatMap(({ x, y, w }) => [at(x[0], y, -w), at(x[1], y, -w), at(x[1], y, w), at(x[0], y, w)]);

const PATCH_CELLS = 12;
const PATCH = { z: 0.135, h: [0.225, 0.495] as [number, number] };

export function createAttackScene(random: () => number) {
  const cells = Array.from({ length: PATCH_CELLS ** 2 }, (_, i) => ({
    row: Math.floor(i / PATCH_CELLS),
    col: i % PATCH_CELLS,
    rgb: [0, 0, 0].map(() => Math.round(40 + random() * 215)).join(),
    order: random(),
  }));

  return (x: CanvasRenderingContext2D, project: Project, frame: Frame): void => {
    const { alpha, patch, travel, small } = frame;
    const trace = (points: Vec[], close = true): void => {
      x.beginPath();
      for (const p of points) {
        const [px, py] = project(p);
        x.lineTo(px, py);
      }
      if (close) x.closePath();
    };
    /** `ghost` 0–1: from solid to a dark shape with a faint outline. */
    const solid = (s: Solid, line: number, ghost = 0): void => {
      const pts = corners(s);
      const flat = pts.map(project);
      FACES.forEach((face, k) => {
        const area = face.reduce((sum, i, n) => {
          const j = face[(n + 1) % face.length];
          return sum + flat[i][0] * flat[j][1] - flat[j][0] * flat[i][1];
        }, 0);
        if (area <= 0) return;
        trace(face.map((i) => pts[i]));
        x.fillStyle = `rgb(${SHADES[k].map((c, n) => Math.round(c + (DARK[n] - c) * ghost)).join()})`;
        x.fill();
        x.strokeStyle = `rgba(${BLUE},${line * (1 - 0.45 * ghost)})`;
        x.stroke();
      });
    };
    const wheel = (cx: number, r: number, z: number, ghost = 0): void => {
      trace(
        Array.from({ length: 18 }, (_, k) => {
          const a = (k / 18) * Math.PI * 2;
          return at(cx + Math.cos(a) * r, r + Math.sin(a) * r, z);
        }),
      );
      x.fillStyle = "rgb(4,8,14)";
      x.fill();
      x.strokeStyle = `rgba(${BLUE},${0.7 * (1 - 0.45 * ghost)})`;
      x.stroke();
    };
    /** Rectangle on a rear face, seen from behind. */
    const plate = (px: number, z0: number, z1: number, h0: number, h1: number, fill: string): void => {
      trace([at(px, h0, z0), at(px, h0, z1), at(px, h1, z1), at(px, h1, z0)]);
      x.fillStyle = fill;
      x.fill();
    };

    x.save();
    x.lineJoin = "round";
    x.lineWidth = 1.1;

    // Road edges and moving lane markings
    x.globalAlpha = alpha;
    x.strokeStyle = `rgba(${BLUE},0.4)`;
    for (const z of [ROAD.far, ROAD.near]) {
      trace([[-ROAD.x, GROUND, z], [ROAD.x, GROUND, z]], false);
      x.stroke();
    }
    x.lineWidth = 2;
    x.strokeStyle = "rgba(255,255,255,0.55)";
    const gap = 0.36;
    for (let d = -ROAD.x - (travel % gap); d < ROAD.x; d += gap) {
      const from = Math.max(-ROAD.x, d);
      const to = Math.min(ROAD.x, d + gap * 0.5);
      if (to <= from) continue;
      trace([[from, GROUND, ROAD.lane], [to, GROUND, ROAD.lane]], false);
      x.stroke();
    }
    x.lineWidth = 1.1;

    // Truck: its outline breaks up as the model stops seeing it
    x.setLineDash(patch > 0.5 ? [3, 4] : []);
    solid(CAB, 0.75, patch);
    solid(CARGO, 0.75, patch);
    for (const wx of [0.26, 0.41, 1.0]) wheel(wx, 0.07, 0.2, patch);
    x.setLineDash([]);
    x.globalAlpha = alpha * (1 - 0.5 * patch);
    for (const side of [-1, 1]) plate(TRUCK_REAR - 0.002, side * 0.18, side * 0.13, 0.12, 0.15, `rgb(${RED})`);

    // Adversarial patch
    x.globalAlpha = alpha;
    const cw = (PATCH.z * 2) / PATCH_CELLS;
    const ch = (PATCH.h[1] - PATCH.h[0]) / PATCH_CELLS;
    for (const { row, col, rgb, order } of cells) {
      if (order >= patch) continue;
      const z0 = -PATCH.z + col * cw;
      const h0 = PATCH.h[0] + row * ch;
      plate(TRUCK_REAR - 0.004, z0, z0 + cw, h0, h0 + ch, `rgb(${rgb})`);
    }

    // What the camera looks at
    const rgb = patch > 0.5 ? RED : BLUE;
    const [z] = CARGO.z;
    const [low, high] = CARGO.h;
    const target = [at(TRUCK_REAR, low, -z), at(TRUCK_REAR, low, z), at(TRUCK_REAR, high, z), at(TRUCK_REAR, high, -z)];
    target.forEach((corner, k) => {
      trace([CAMERA, corner, target[(k + 1) % 4]]);
      x.fillStyle = `rgba(${rgb},0.045)`;
      x.fill();
      trace([CAMERA, corner], false);
      x.strokeStyle = `rgba(${rgb},0.32)`;
      x.stroke();
    });

    // Car
    solid(BODY, 0.95);
    solid(CABIN, 0.95);
    for (const wx of [-0.97, -0.6]) wheel(wx, 0.058, 0.15);
    for (const side of [-1, 1]) plate(-1.096, side * 0.135, side * 0.08, 0.1, 0.13, `rgb(${RED})`);
    const [ex, ey] = project(CAMERA);
    x.beginPath();
    x.arc(ex, ey, 2.6, 0, Math.PI * 2);
    x.fillStyle = "#fff";
    x.fill();

    // What the model reports
    const outline = [...corners(CARGO), ...corners(CAB)].map(project);
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => p[1]);
    const [l, r, t, b] = [Math.min(...xs) - 9, Math.max(...xs) + 9, Math.min(...ys) - 9, Math.max(...ys) + 12];
    const arm = small ? 9 : 14;
    x.globalAlpha = alpha * (1 - patch);
    x.strokeStyle = `rgb(${BLUE})`;
    x.lineWidth = 1.8;
    for (const [bx, by, dx, dy] of [[l, t, 1, 1], [r, t, -1, 1], [r, b, -1, -1], [l, b, 1, -1]]) {
      x.beginPath();
      x.moveTo(bx + dx * arm, by);
      x.lineTo(bx, by);
      x.lineTo(bx, by + dy * arm);
      x.stroke();
    }
    x.globalAlpha = alpha * Math.abs(patch * 2 - 1);
    x.font = `500 ${small ? 10 : 11.5}px "JetBrains Mono", Consolas, monospace`;
    x.textAlign = "center";
    x.lineWidth = 4;
    x.strokeStyle = "rgba(4,6,12,0.85)";
    const text = patch > 0.5 ? frame.missed : frame.seen;
    x.strokeText(text, (l + r) / 2, t - 10);
    x.fillStyle = `rgb(${rgb})`;
    x.fillText(text, (l + r) / 2, t - 10);
    x.restore();
  };
}
