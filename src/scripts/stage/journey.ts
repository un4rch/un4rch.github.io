// WebGL stage: the same particles go through random walks -> portrait -> streams of the biography ->
// models run ad hoc -> pipeline -> race of both runs -> road -> chart of the account (-> Monte Carlo,
// if the simulator is open) -> bars of the career -> terrain of the skills -> portrait again. This file
// is the choreography: it turns the scroll into the progress of each form (shaders.ts draws them) and
// places the labels of the page on top.
import type { PickList } from "../pick-list";
import { mulberry, PATHS, STEPS } from "../simulation";
import { createPatch } from "./patch";
import { samplePortrait } from "./portrait";
import { PHOTO_FRAG, PHOTO_VERT, POINT_FRAG, POINT_VERT, SOLID_FRAG, SOLID_VERT } from "./shaders";
import { PEAKS, signsAround, terrainCamera, terrainMesh, terrainParticles, topOf } from "./terrain";
import { createTimeline } from "./timeline";
import { TRUCK, vehicleParticles, vehicleSolids } from "./vehicles";

type Vec = [number, number, number];

export interface Journey {
  /** `scroll` is the smoothed scroll position. */
  frame: (time: number, dt: number, scroll: number) => void;
  /** New Monte Carlo paths: the drawn ones bend towards them. */
  setPaths: (table: Float32Array) => void;
}

/** Chart of the account. The box is in pixels of the screen: x of both ends, y of both limits. */
export interface AccountChart {
  box: () => { left: number; right: number; target: number; loss: number };
  /** Balance after each trade, 0 at the maximum loss and 1 at the target. */
  curve: number[];
  /** Initial balance in the same scale. */
  start: number;
  hasTarget: boolean;
}

interface Options {
  canvas: HTMLCanvasElement;
  photo: HTMLImageElement;
  calm: boolean;
  paths: Float32Array;
  projects: PickList;
  skills: PickList;
  chart: AccountChart | null;
}

const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mixVec = (a: Vec, b: Vec, t: number): Vec => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ramp = (from: number, to: number, x: number): number => clamp((x - from) / (to - from));
const smooth = (from: number, to: number, x: number): number => {
  const t = ramp(from, to, x);
  return t * t * (3 - 2 * t);
};

/** Engineering, AI and Markets: tint in the streams (same order as `streams` in profile.ts). */
const TINTS = [0.86, 0.93, 1, 0.42, 0.74, 1, 0.98, 0.76, 0.36];
const STREAMS = 3;
const FILAMENTS = 34;
/** The first run took 4 months; the second, 3 weeks. */
const WEEKS = 17.4;
const SPEED = 15;

/** Story of the projects, in screens of the pinned scroll: a run each and the way between them. */
const RUN = 2.1;
const FIRST = 0.2;
const LEAVE = FIRST + RUN;
const SECOND = LEAVE + 0.9;
const STORY = SECOND + RUN;
/** Where the list goes for each project: the race is over; the visitor has the patch at hand. */
const PICK = [FIRST + 0.97 * RUN, SECOND + 0.6 * RUN];
/** Skills: scroll of the tour, in peaks. The last one also has its time. */
const TOUR = PEAKS.length - 1 + 0.35;
/** Stream whose tint each peak takes: Markets, AI, Engineering and none. */
const PEAK_TINTS = [2, 1, 0, 3];
/** Points of the wake that the pointer leaves on the portrait. */
const WAKE = 6;
const CURVE = 160;

/** Screen fractions. `trunk`: y left, y node, x rise, x settle. `entry`: x, y, x where it joins. */
interface Layout {
  trunk: [number, number, number, number];
  node: number;
  entry: number[];
}
const WIDE: Layout = {
  trunk: [0.945, 0.41, 0.38, 0.75],
  node: 0.91,
  entry: [-0.06, 0, 0, 0.55, -0.08, 0.68, 0.55, 1.1, 0.74],
};
const NARROW: Layout = {
  trunk: [0.33, 0.21, 0.15, 0.75],
  node: 0.86,
  entry: [-0.1, 0, 0, 0.06, 0.06, 0.52, 0.42, 0.44, 0.72],
};

/** Camera of the road: inside the pipeline, behind the car and in the driver's place. */
const CAMERA: { at: Vec; look: Vec }[] = [
  { at: [0, 2.3, -15], look: [0, 2.3, 10] },
  { at: [4.9, 3.3, -11.5], look: [-1.1, 1.3, 5] },
  { at: [0, 1.4, -1.2], look: [0, 1.95, 9] },
];

/** Rows: right, up and forward. */
function lookAt(at: Vec, look: Vec): Vec[] {
  const unit = (v: Vec): Vec => {
    const l = Math.hypot(...v);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const f = unit([look[0] - at[0], look[1] - at[1], look[2] - at[2]]);
  const r = unit([f[2], 0, -f[0]]);
  return [r, [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], f];
}

function program(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vert],
    [gl.FRAGMENT_SHADER, frag],
  ] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "program");
  return p;
}

function uniforms(gl: WebGL2RenderingContext, p: WebGLProgram): (name: string) => WebGLUniformLocation | null {
  const cache = new Map<string, WebGLUniformLocation | null>();
  return (name) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(p, name));
    return cache.get(name) ?? null;
  };
}

/** Returns null when the page should keep its static version. */
export function createJourney({ canvas, photo, calm, paths, projects, skills, chart }: Options): Journey | null {
  const find = <T extends Element = HTMLElement>(selector: string): T => {
    const el = document.querySelector<T>(selector);
    if (!el) throw new Error(`Missing ${selector}`);
    return el;
  };
  const hero = find("#top");
  const about = find("#about");
  const work = find("#projects");
  const record = find("#record");
  const path = find("#path");
  const peaks = find("#skills");
  const contact = find("#contact");
  const farewell = find(".contact-photo");

  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: true, powerPreference: "high-performance" });
  if (!gl) return null;

  const random = mulberry(11);
  const count = Math.min(window.innerWidth, window.innerHeight) <= 600 ? 26_000 : 60_000;
  const sample = samplePortrait(photo, count, random);
  if (!sample) return null;

  /* Particles ------------------------------------------------------------ */
  const seed = new Float32Array(count * 4).map(() => random());
  // The colder light of the photo goes to AI, the neutral one to Engineering and the warm one to Markets
  const warmth = Float32Array.from({ length: count }, (_, i) => sample.rgb[i * 3] - sample.rgb[i * 3 + 2] + random() * 0.08);
  const rank = Uint32Array.from({ length: count }, (_, i) => i).sort((a, b) => warmth[a] - warmth[b]);
  const stream = new Float32Array(count * 4);
  rank.forEach((i, place) => {
    const id = [1, 0, 2][Math.min(STREAMS - 1, Math.floor((place / count) * STREAMS))];
    const filament = Math.floor(random() * FILAMENTS);
    // Denser in the middle of the bundle
    const k = (filament / (FILAMENTS - 1)) * 2 - 1;
    const index = id * FILAMENTS + filament;
    stream.set(
      [index, Math.sign(k) * Math.abs(k) ** 1.5 + (random() - 0.5) * 0.012, random(), Math.floor((index * PATHS) / (STREAMS * FILAMENTS))],
      i * 4,
    );
  });

  const buffer = (location: number, size: number, data: Float32Array): void => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, size, gl.FLOAT, false, 0, 0);
  };

  let points: WebGLProgram;
  let picture: WebGLProgram;
  let bodies: WebGLProgram;
  try {
    points = program(gl, POINT_VERT, POINT_FRAG);
    picture = program(gl, PHOTO_VERT, PHOTO_FRAG);
    bodies = program(gl, SOLID_VERT, SOLID_FRAG);
  } catch (error) {
    console.warn("[stage]", error);
    return null;
  }
  const pointU = uniforms(gl, points);
  const photoU = uniforms(gl, picture);
  const bodyU = uniforms(gl, bodies);

  const pointVao = gl.createVertexArray();
  gl.bindVertexArray(pointVao);
  buffer(0, 2, sample.uv);
  buffer(1, 3, sample.rgb);
  buffer(2, 4, seed);
  buffer(3, 4, stream);
  buffer(4, 4, vehicleParticles(count, 0.3, 0.1, random));
  buffer(5, 4, terrainParticles(count, random));

  /** The photo is a rectangle without attributes. */
  const photoVao = gl.createVertexArray();

  const solids = vehicleSolids();
  const solidVao = gl.createVertexArray();
  gl.bindVertexArray(solidVao);
  buffer(0, 4, solids);
  const ground = terrainMesh();
  const groundVao = gl.createVertexArray();
  gl.bindVertexArray(groundVao);
  buffer(0, 4, ground);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photo);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);

  /* Monte Carlo paths: texture 1 is the drawn simulation and texture 2, the next one */
  const pathTextures = [1, 2].map((unit) => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { unit, table: paths };
  });
  const upload = (slot: number, table: Float32Array): void => {
    pathTextures[slot].table = table;
    gl.activeTexture(gl.TEXTURE0 + pathTextures[slot].unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, STEPS, PATHS, 0, gl.RGBA, gl.FLOAT, table);
  };
  upload(0, paths);
  upload(1, paths);
  let bend = 1;

  /* Balance of the account, in texture 3 */
  const trades = (chart?.curve.length ?? 0) > 1;
  if (chart && trades) {
    const last = chart.curve.length - 1;
    const line = Float32Array.from({ length: CURVE }, (_, i) => {
      const at = (i / (CURVE - 1)) * last;
      const from = Math.min(Math.floor(at), last - 1);
      return lerp(chart.curve[from], chart.curve[from + 1], at - from);
    });
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, CURVE, 1, 0, gl.RED, gl.FLOAT, line);
  }

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);

  let lost = false;
  canvas.addEventListener("webglcontextlost", () => {
    lost = true;
    document.documentElement.classList.remove("gl", "gl-still");
  });

  /** Without motion there is no loop: each action draws once. */
  const redraw = (): void => {
    if (calm) journey?.frame(0, 0, window.scrollY);
  };
  let journey: Journey | null = null;

  /* Pointer --------------------------------------------------------------- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, inside: false };
  if (!calm && window.matchMedia("(pointer: fine)").matches) {
    window.addEventListener(
      "pointermove",
      (e) => {
        pointer.x = e.clientX;
        pointer.y = e.clientY;
        pointer.inside = true;
      },
      { passive: true },
    );
    document.documentElement.addEventListener("pointerleave", () => (pointer.inside = false));
  }
  /** Each point follows the one before; the glow grows with the movement and calms down with it. */
  const wake = Array.from({ length: WAKE }, () => ({ x: -999, y: -999 }));
  let glow = 0;

  /* The simulation tilts with a drag and springs back */
  const fanSlot = find("#anchor-record");
  const tilt = { yaw: 0, pitch: 0, x: 0, y: 0, held: false };
  fanSlot.addEventListener("pointerdown", (e) => {
    Object.assign(tilt, { x: e.clientX, y: e.clientY, held: true });
    fanSlot.setPointerCapture(e.pointerId);
  });
  fanSlot.addEventListener("pointermove", (e) => {
    if (!tilt.held) return;
    tilt.yaw = Math.max(-0.5, Math.min(0.5, tilt.yaw + (e.clientX - tilt.x) * 0.006));
    tilt.pitch = Math.max(-0.2, Math.min(0.2, tilt.pitch + (e.clientY - tilt.y) * 0.003));
    Object.assign(tilt, { x: e.clientX, y: e.clientY });
    redraw();
  });
  for (const type of ["pointerup", "pointercancel"]) fanSlot.addEventListener(type, () => (tilt.held = false));

  /* The terrain turns around the current peak with a drag */
  const landSlot = find(".skills-stage");
  const spin = { turn: 0, x: 0, held: false };
  landSlot.addEventListener("pointerdown", (e) => {
    Object.assign(spin, { x: e.clientX, held: true });
    landSlot.setPointerCapture(e.pointerId);
  });
  landSlot.addEventListener("pointermove", (e) => {
    if (!spin.held) return;
    spin.turn = Math.max(-1.3, Math.min(1.3, spin.turn - (e.clientX - spin.x) * 0.005));
    spin.x = e.clientX;
    redraw();
  });
  for (const type of ["pointerup", "pointercancel"]) landSlot.addEventListener(type, () => (spin.held = false));

  /* Page elements driven by the scroll ------------------------------------- */
  const clausesOf = (el: Element): HTMLElement[] => [...el.querySelectorAll<HTMLElement>("[data-beat]")];
  /** Part of its scene in which each clause lights up. */
  const beats: Record<"about" | "thesis" | "attack", [number, number][]> = {
    about: [[-0.22, 0.14], [0.22, 0.46], [0.5, 0.74], [0.8, 0.96]],
    thesis: [[-0.42, -0.12], [0.16, 0.36], [0.56, 0.9]],
    attack: [[-0.16, 0.06], [0.22, 0.42], [0.8, 0.95]],
  };
  const [aboutText, thesisText, attackText] = [about, ...work.querySelectorAll(".proj-row")].map(clausesOf);
  /** The pieces of a paragraph light up one after the other, each one for as long as its text. */
  beats.about = beats.about.flatMap(([from, to], beat) => {
    const lengths = aboutText.filter((el) => Number(el.dataset.beat) === beat).map((el) => el.textContent!.length);
    const pace = (to - from) / lengths.reduce((sum, n) => sum + n, 0);
    let at = from;
    return lengths.map((n): [number, number] => [at, (at += n * pace)]);
  });
  const light = (clauses: HTMLElement[], parts: [number, number][], at: number, all: boolean): void =>
    clauses.forEach((el, i) => {
      const [from, to] = parts[i];
      el.style.setProperty("--lit", all ? "1" : ramp(from, to, at).toFixed(4));
      // Low phones show one step at a time
      const last = i === parts.length - 1;
      el.closest("dl > div")?.classList.toggle("now", (i === 0 || at >= from) && (last || at < parts[i + 1][0]));
    });
  const labels = [...about.querySelectorAll<HTMLElement>("[data-stream]")];
  const node = about.querySelector<HTMLElement>(".st-node");
  const thesisStage = find(".thesis");
  const sim = find<HTMLDetailsElement>("#sim");
  const hud = find(".hud");
  const patch = createPatch(find<HTMLButtonElement>(".patch"), find(".patch-tray"), calm, () => redraw());
  const limits = [...fanSlot.querySelectorAll<SVGPolygonElement>("polygon")];
  const limitLabels = [...fanSlot.querySelectorAll<HTMLElement>(".limit")];
  const timeline = createTimeline(path, calm, () => redraw());
  /** Tools of each area, each one in its place on the slope. */
  const signs = [...peaks.querySelectorAll(".skill-row")].slice(0, PEAKS.length).map((row, i) => {
    const tools = [...row.querySelectorAll<HTMLElement>(".tool")];
    const places = signsAround(i, tools.length);
    return tools.map((el, n) => ({ el, place: places[n], half: 0, tall: 0, x: 0, y: 0, up: 0 }));
  });
  const names = [...peaks.querySelectorAll<HTMLElement>(".peak-name")].slice(0, PEAKS.length);
  names.forEach((el, i) => el.addEventListener("click", () => skills.onPick(i)));

  /* Layout, measured only when it changes */
  interface Box {
    top: number;
    height: number;
    /** Its first child stays on screen while it scrolls. */
    sticky: boolean;
  }
  const boxes = new Map<HTMLElement, Box>();
  const tracked = [hero, about, work, record, fanSlot, path, peaks, contact];
  const nowhere = { x: 0, y: 0, w: 1, h: 1 };
  let slots = { thesis: nowhere, attack: nowhere, land: nowhere };
  const measure = (): void => {
    // Taller than the window: it scrolls to its end before it stays
    const table = path.firstElementChild as HTMLElement;
    path.style.setProperty("--pin-top", `${Math.min(0, window.innerHeight - table.offsetHeight)}px`);
    for (const el of tracked) {
      const r = el.getBoundingClientRect();
      const sticky = !!el.firstElementChild && getComputedStyle(el.firstElementChild).position === "sticky";
      boxes.set(el, { top: r.top + window.scrollY, height: r.height, sticky });
    }
    const place = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const pin = el.closest("section")!.firstElementChild!.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top - pin.top + r.height / 2, w: r.width / 2, h: r.height / 2 };
    };
    slots = { thesis: place(thesisStage), attack: place(find(".road")), land: place(landSlot) };
    for (const sign of signs.flat()) Object.assign(sign, { half: sign.el.offsetWidth / 2, tall: sign.el.offsetHeight });
    timeline.measure();
  };
  measure();
  const observer = new ResizeObserver(() => {
    measure();
    redraw();
  });
  // On phones the drawing areas give way to the open row of their list
  for (const el of [document.body, thesisStage, landSlot]) observer.observe(el);
  window.addEventListener("resize", measure);

  let ratio = 1;
  let quality = 1;
  let budget = { frames: 0, spent: 0 };
  let grow = 0;
  let intro = 0;
  let develop = 0;
  let driven = 0;
  /** Point of the projects story when the scroll does not drive it. */
  let clock = 0;
  /** The same for the tour of the peaks. */
  let tourClock = 0;
  /** Drawing area of the terrain, which follows the one of the page smoothly. */
  const stand = { x: 0, y: 0, w: 0, h: 0 };
  /** 0–1: the photo comes back in Contact. */
  let arrive = Number(calm);
  /** The simulator opens with a short transition; `raised` is how far its paths are from the chart. */
  let simOpen = Number(sim.open);
  let raised = 0;

  /* Picking a project or a skill travels to its part of the scroll, through everything in between */
  let trip: { list: PickList; index: number; from: number; to: number; start: number; ms: number } | null = null;
  for (const type of ["wheel", "touchstart", "keydown"]) window.addEventListener(type, () => (trip = null), { passive: true });
  /** The project picked in the list: its whole text is lit until the scroll leaves it. */
  let picked = -1;
  const isPinned = (el: HTMLElement): boolean => {
    const { sticky, height } = boxes.get(el)!;
    return sticky && height > window.innerHeight * 1.3;
  };
  /** `parts`: length of the story of the section; `stops`: where each row is in it. */
  const guide = (list: PickList, section: HTMLElement, parts: number, stops: number[], picked?: (index: number) => void): void => {
    list.onPick = (index) => {
      if (!isPinned(section)) {
        list.show(index);
        redraw();
        return;
      }
      const { top, height } = boxes.get(section)!;
      const unit = (height - window.innerHeight) / parts;
      const to = top + stops[index] * unit;
      const ms = Math.max(900, Math.min(2800, (Math.abs(to - window.scrollY) / unit) * 900));
      picked?.(index);
      trip = { list, index, from: window.scrollY, to, start: performance.now(), ms };
    };
  };
  guide(projects, work, STORY, PICK, (index) => (picked = index));
  guide(skills, peaks, TOUR, PEAKS.map((_, i) => i));

  if (calm) grow = intro = develop = 1;
  // "gl-still": the forms are drawn without motion, and the photo stays a plain image
  document.documentElement.classList.add(calm ? "gl-still" : "gl");

  journey = {
    setPaths(table) {
      const [from, to] = pathTextures;
      upload(0, bend >= 1 ? to.table : from.table.map((v, i) => lerp(v, to.table[i], bend * bend * (3 - 2 * bend))));
      upload(1, table);
      bend = calm ? 1 : 0;
    },

    frame(time, dt, scroll) {
      if (trip) {
        const t = clamp((performance.now() - trip.start) / trip.ms);
        window.scrollTo({ top: lerp(trip.from, trip.to, t * t * (3 - 2 * t)), behavior: "instant" });
        if (t === 1) trip = null;
      }
      const w = window.innerWidth;
      const h = window.innerHeight;
      const narrow = w <= 860 && h > w;
      const layout = narrow ? NARROW : WIDE;
      const box = (el: HTMLElement): Box => boxes.get(el)!;
      const endOf = (el: HTMLElement): number => box(el).top + box(el).height - h;
      /** 0–1 along the pinned part of a scene; short screens have none, so it plays as it comes in. */
      const progress = (el: HTMLElement): number => {
        const { top } = box(el);
        return isPinned(el) ? (scroll - top) / (endOf(el) - top) : ramp(top - h * 0.7, top + h * 0.1, scroll) * 1.2 - 0.2;
      };
      /** How far the scene is from its pinned place, in pixels. */
      const offset = (el: HTMLElement): number => {
        const { top } = box(el);
        return scroll < top ? top - scroll : Math.min(0, endOf(el) - scroll);
      };
      /** Screen position of a scene that scrolls with the page. */
      const rise = (el: HTMLElement): number => (isPinned(el) ? 0 : box(el).top - scroll);
      /** Labels only while the scene is still, since the particles do not move with the page. */
      const held = (el: HTMLElement): number =>
        isPinned(el) ? 1 - smooth(0, h * 0.12, Math.abs(offset(el))) : 1 - smooth(h * 0.6, h, Math.abs(offset(el)));

      /* Where we are */
      const runway = box(hero).height - h;
      const dissolve = calm ? 1 : ramp(h * 0.03, runway + h * 0.45, scroll);
      const q = progress(about);
      const join = calm ? [1, 1, 1] : [smooth(-0.4, 0.2, q), smooth(0.26, 0.5, q), smooth(0.48, 0.76, q)];
      let tangle = ramp(endOf(about) + h * 0.06, endOf(about) + h * 1.05, scroll);
      const pinned = isPinned(work);
      if (!pinned) {
        // Short screens and pages without motion: the list decides, and the story runs by itself up to there
        const goal = PICK[projects.active];
        if (calm) clock = goal;
        else if (scroll > box(work).top - h * 0.6) clock += Math.max(-dt * 1.3, Math.min(dt * 1.3, goal - clock));
      }
      const story = pinned ? (scroll - box(work).top) / ((box(work).height - h) / STORY) : clock;
      if (pinned) projects.show(trip?.list === projects ? trip.index : Number(story > (LEAVE + SECOND) / 2));
      if (!trip && projects.active !== picked) picked = -1;
      const q1 = (story - FIRST) / RUN;
      const q2 = (story - SECOND) / RUN;
      const pipe = smooth(0.12, 0.36, q1);
      const race = smooth(0.46, 0.6, q1);
      const weeks = WEEKS * ramp(0.6, 0.93, q1);
      const tunnel = ramp(LEAVE + 0.02, LEAVE + 0.55, story);
      const unroll = smooth(LEAVE + 0.45, SECOND + 0.12, story);
      const enter = smooth(0.18, 0.4, q2);
      const away = smooth(endOf(work), endOf(work) + h * 0.7, scroll);
      let account = chart ? ramp(box(record).top - h * 0.8, box(record).top - h * 0.1, scroll) : 0;
      simOpen = calm ? Number(sim.open) : clamp(simOpen + (sim.open ? dt : -dt) / 0.6);
      const risen = box(fanSlot).top - Math.max(h * 0.3, 270);
      if (sim.open) raised = ramp(risen - h * 0.42, risen, scroll);
      let fan = simOpen * raised;
      let career = ramp(box(path).top - h * 0.85, box(path).top - h * 0.15, scroll);
      // Path scrolls as a list on phones: its last bars stay until they leave the screen
      let land = ramp(box(peaks).top - h * (narrow ? 0.6 : 0.9), box(peaks).top - h * (narrow ? 0.02 : 0.1), scroll);
      let home = ramp(box(contact).top - h * 0.9, box(contact).top - h * 0.08, scroll);
      const toured = isPinned(peaks);
      const part = Math.max(0, Math.min(PEAKS.length - 1, (scroll - box(peaks).top) / ((box(peaks).height - h) / TOUR)));
      if (toured) skills.show(trip?.list === skills ? trip.index : Math.round(part));
      else if (calm) tourClock = skills.active;
      else tourClock += Math.max(-dt * 1.4, Math.min(dt * 1.4, skills.active - tourClock));
      const tour = toured ? Math.floor(part) + ramp(0.2, 0.8, part % 1) : tourClock;
      let light0 = 1;
      if (calm) {
        // One still form per section, without anything in between
        const middle = scroll + h * 0.5;
        tangle = Number(middle > box(work).top);
        account = Number(chart !== null && middle > box(record).top);
        fan = Number(sim.open && middle > box(fanSlot).top);
        career = Number(middle > box(path).top);
        land = Number(middle > box(peaks).top);
        home = Number(middle > box(contact).top);
        light0 = Number(middle > box(about).top);
      }

      hero.style.setProperty("--leave", ramp(h * 0.04, Math.max(h * 0.4, runway * 0.95), scroll).toFixed(4));
      if (Math.abs(offset(about)) < h) light(aboutText, beats.about, q, calm);
      if (Math.abs(offset(work)) < h) {
        light(thesisText, beats.thesis, q1, !pinned || picked === 0);
        light(attackText, beats.attack, q2, !pinned || picked === 1);
      }
      if (Math.abs(offset(about)) < h) {
        const [y0, y1, rise, settle] = layout.trunk;
        const trunkY = (x: number): number => y0 + (y1 - y0) * smooth(rise, settle, x) + Math.sin(x * 7 + time * 0.00022) * 0.012;
        const still = held(about);
        labels.forEach((el) => {
          el.style.opacity = String(smooth(0.35, 0.8, join[Number(el.dataset.stream)]) * still);
        });
        if (node) {
          node.style.transform = `translate(${layout.node * w}px, ${trunkY(layout.node) * h}px)`;
          node.style.opacity = String(still);
          node.style.setProperty("--power", (0.35 + 0.65 * join[2]).toFixed(3));
        }
      }
      if (Math.abs(offset(work)) < h) {
        const still = held(work) * (1 - smooth(0, 0.3, tunnel));
        thesisStage.style.setProperty("--pipe", (still * smooth(0.7, 1, pipe) * (1 - smooth(0, 0.3, race))).toFixed(3));
        thesisStage.style.setProperty("--race", (still * smooth(0.75, 1, race)).toFixed(3));
        thesisStage.style.setProperty("--now", (weeks / WEEKS).toFixed(4));
        thesisStage.classList.toggle("second-done", weeks >= 3);
        thesisStage.classList.toggle("first-done", weeks >= WEEKS - 0.01);
      }

      if (Math.abs(offset(path)) < h * 1.2) {
        timeline.update(isPinned(path) ? ramp(box(path).top - h * 0.35, endOf(path) - h * 0.12, scroll) : null, dt);
      }

      /* Road camera: follows the pointer a little */
      const follow = 1 - Math.exp(-dt * 6);
      pointer.tx += ((pointer.inside ? pointer.x / w - 0.5 : 0) - pointer.tx) * follow;
      pointer.ty += ((pointer.inside ? pointer.y / h - 0.5 : 0) - pointer.ty) * follow;
      driven = calm ? 0 : driven + dt * SPEED * (1 + 1.6 * tunnel * (1 - unroll));
      const at = mixVec(mixVec(CAMERA[0].at, CAMERA[1].at, unroll), CAMERA[2].at, enter);
      const look = mixVec(mixVec(CAMERA[0].look, CAMERA[1].look, unroll), CAMERA[2].look, enter);
      look[0] += pointer.tx * 1.1;
      look[1] -= pointer.ty * 0.5;
      const axes = lookAt(at, look);
      const truckZ = lerp(9.5, 6.6, enter) + (calm ? 0 : 90 * away * away) + (calm ? 0 : Math.sin(time * 0.0007) * 0.12);
      const slot = slots.attack;
      const view: Vec = [
        lerp(Math.min(w, h * 1.3) * 0.62, Math.min(slot.w * 1.75, slot.h * 2.1), enter),
        slot.x,
        lerp(h * 0.5, slot.y, unroll) + rise(work),
      ];
      type Camera = { at: Vec; axes: Vec[]; view: Vec };
      /** The third number is the distance. */
      const project = ({ at, axes, view }: Camera, p: Vec): Vec => {
        const d: Vec = [p[0] - at[0], p[1] - at[1], p[2] - at[2]];
        const [vx, vy, vz] = axes.map((a) => a[0] * d[0] + a[1] * d[1] + a[2] * d[2]);
        return [view[1] + (vx * view[0]) / vz, view[2] - (vy * view[0]) / vz, vz];
      };
      const roadCam: Camera = { at, axes, view };
      const toScreen = (p: Vec): Vec => project(roadCam, p);

      /* Camera of the terrain, and what stands on it */
      if (!spin.held) spin.turn *= calm ? 1 : Math.exp(-dt * (Math.abs(tour - Math.round(tour)) > 0.02 ? 4 : 0.5));
      const flight = terrainCamera(tour, 1 - smooth(0.15, 1, land), spin.turn + (calm ? 0 : Math.sin(time * 0.00016) * 0.07));
      const settle = calm || !stand.w ? 1 : 1 - Math.exp(-dt * 7);
      for (const side of ["x", "y", "w", "h"] as const) stand[side] += (slots.land[side] - stand[side]) * settle;
      const landCam: Camera = {
        at: flight.at,
        axes: lookAt(flight.at, flight.look),
        view: [Math.min(stand.w * 1.75, stand.h * 2.1), stand.x, stand.y + rise(peaks)],
      };
      if (Math.abs(offset(peaks)) < h) {
        const shown = smooth(0.85, 1, land) * held(peaks);
        const shift = rise(peaks);
        const edge = narrow ? 0 : stand.x - stand.w;
        signs.forEach((tools, i) => {
          const here = shown * (1 - smooth(0.12, 0.4, Math.abs(tour - i)));
          for (const sign of tools) {
            [sign.x, sign.y] = project(landCam, sign.place);
            sign.el.style.opacity = here.toFixed(3);
          }
          if (narrow || !here) return;
          // The nearest ones keep their height; the ones they would cover get a longer pole
          const placed: { x: number; half: number; top: number; bottom: number }[] = [];
          for (const sign of [...tools].sort((a, b) => b.y - a.y)) {
            const { x, half, tall } = sign;
            let top = sign.y;
            for (const other of placed) {
              if (Math.abs(x - other.x) < half + other.half + 8 && top + tall + 6 > other.top && top < other.bottom + 6) top = other.top - tall - 6;
            }
            placed.push({ x, half, top, bottom: top + tall });
            placed.sort((a, b) => b.top - a.top);
            sign.up += (sign.y - top - sign.up) * (calm ? 1 : 1 - Math.exp(-dt * 9));
            sign.el.style.setProperty("--up", `${sign.up.toFixed(1)}px`);
            sign.el.style.transform = `translate(${x.toFixed(1)}px, ${(sign.y - shift - sign.up).toFixed(1)}px)`;
          }
        });
        names.forEach((el, i) => {
          const [x, y, far] = project(landCam, topOf(i));
          const near = 1 - smooth(0.2, 0.8, Math.abs(tour - i));
          el.style.opacity = (far > 2 && x > edge && x < w - 30 ? shown * (narrow ? near : 0.5 + 0.5 * near) : 0).toFixed(3);
          el.style.transform = `translate(${x.toFixed(1)}px, ${(y - shift).toFixed(1)}px)`;
          el.classList.toggle("here", near > 0.5);
        });
      }

      /* What the model sees, and the patch */
      const watching = smooth(0.75, 1, enter) * held(work);
      let ghost = 0;
      if (Math.abs(offset(work)) < h) {
        const [left, top] = toScreen([-TRUCK.half, TRUCK.high, truckZ]);
        const [right, bottom] = toScreen([TRUCK.half, 0.5, truckZ]);
        const [px, py] = toScreen([0, 2.45, truckZ]);
        const shift = rise(work);
        ghost = patch.update({ x: px, y: py - shift, size: (1.35 * view[0]) / (truckZ - at[2]), half: (right - left) / 2 }, watching, q2, dt);
        hud.style.opacity = watching.toFixed(3);
        hud.style.transform = `translate(${left}px, ${top - shift}px)`;
        hud.style.width = `${right - left}px`;
        hud.style.height = `${bottom - top}px`;
        hud.classList.toggle("missed", ghost > 0.5);
        work.style.setProperty("--dock", (smooth(0.3, 0.9, enter) * held(work)).toFixed(3));
      }

      /* Limits of the simulation, over the particles */
      const slotBox = fanSlot.getBoundingClientRect();
      if (!tilt.held) {
        tilt.yaw *= calm ? 0 : Math.exp(-dt * 5);
        tilt.pitch *= calm ? 0 : Math.exp(-dt * 5);
      }
      const fanCam = {
        x: slotBox.left + slotBox.width * 0.5,
        y: slotBox.top + slotBox.height * 0.5,
        size: Math.min(slotBox.width * 0.39, slotBox.height * 0.5),
        yaw: -0.16 + (calm ? 0 : Math.sin(time * 0.0002) * 0.08) + tilt.yaw,
        pitch: 0.2 + tilt.pitch,
      };
      if (slotBox.bottom > -50 && slotBox.top < h + 50) {
        const [cy, sy, cp, sp] = [Math.cos(fanCam.yaw), Math.sin(fanCam.yaw), Math.cos(fanCam.pitch), Math.sin(fanCam.pitch)];
        const place = (x: number, y: number, z: number): [number, number] => {
          const rx = x * cy - z * sy;
          const rz = x * sy + z * cy;
          const k = (fanCam.size * 4.2) / (4.2 - (y * sp + rz * cp) * 0.65);
          return [fanCam.x - slotBox.left + rx * k, fanCam.y - slotBox.top + (y * cp - rz * sp) * k];
        };
        [-0.75, 0.75].forEach((y, i) => {
          const edge = [place(-1.15, y, -0.6), place(1.15, y, -0.6), place(1.15, y, 0.6), place(-1.15, y, 0.6)];
          limits[i]?.setAttribute("points", edge.map((p) => p.map((v) => v.toFixed(1)).join()).join(" "));
          const [lx, ly] = edge[i === 0 ? 3 : 0];
          if (limitLabels[i]) limitLabels[i].style.transform = `translate(${Math.max(0, lx).toFixed(1)}px, ${(ly + (i ? 14 : -26)).toFixed(1)}px)`;
        });
        fanSlot.style.setProperty("--limits", smooth(0.75, 1, fan).toFixed(3));
      }

      if (lost) return;
      // On phones the text scrolls over the streams on its way out
      const passing = Math.max(...[tangle, career, land, home].map((t) => Math.sin(Math.PI * t)));
      const alpha = light0 * (narrow ? 1 - 0.5 * passing : 1);
      canvas.style.visibility = alpha > 0 ? "visible" : "hidden";
      if (!alpha) return;

      /* Opening: a scroll during it speeds it up */
      if (!calm) {
        const hurry = scroll > h * 0.04 ? 3.5 : 1;
        grow = clamp(grow + (dt * hurry) / 1.15);
        if (grow > 0.8) intro = clamp(intro + (dt * hurry) / 1.7);
        if (intro > 0.78) develop = clamp(develop + (dt * hurry) / 1.15);
        bend = clamp(bend + dt / 0.55);
        arrive = clamp(arrive + (home > 0.93 ? dt / 1.2 : -dt / 0.4));
      }

      /* Size. Fewer particles and pixels on slow machines */
      budget.frames++;
      budget.spent += dt;
      if (budget.frames === 50) {
        const mean = budget.spent / budget.frames;
        if (mean > 0.024 && quality > 0.4 && develop === 1) quality *= 0.75;
        budget = { frames: 0, spent: 0 };
      }
      ratio = Math.min(window.devicePixelRatio || 1, quality < 0.8 ? 1 : 1.75);
      const [bw, bh] = [Math.round(w * ratio), Math.round(h * ratio)];
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }
      gl.viewport(0, 0, bw, bh);
      gl.clearColor(0, 0, 0, 0);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);

      type Uniforms = (name: string) => WebGLUniformLocation | null;
      const shared = (u: Uniforms): void => {
        gl.uniform2f(u("uRes"), w, h);
        gl.uniform1f(u("uTime"), calm ? 0 : time / 1000);
        gl.uniform1f(u("uDevelop"), home > 0 ? arrive : develop);
        gl.uniform1f(u("uDissolve"), home > 0 ? 0 : dissolve);
      };
      const portrait = (u: Uniforms): void => {
        gl.uniform4f(u("uPort"), box0.left + box0.width / 2, box0.top + box0.height / 2, box0.width, box0.height);
      };
      const camera = (u: Uniforms): void => {
        const cam = land > 0 ? landCam : roadCam;
        gl.uniform3f(u("uCamPos"), ...cam.at);
        gl.uniformMatrix3fv(u("uCamRot"), false, [0, 1, 2].flatMap((c) => cam.axes.map((a) => a[c])));
        gl.uniform3f(u("uView"), ...cam.view);
        gl.uniform1f(u("uTruckZ"), land > 0 ? 0 : truckZ);
        gl.uniform1f(u("uCarZ"), -3.6);
      };

      /* Portrait, and the wake of the pointer over it */
      const box0 = (home > 0 ? farewell : photo).getBoundingClientRect();
      const over =
        pointer.inside &&
        (home > 0 ? arrive === 1 : develop === 1 && dissolve < 0.12) &&
        pointer.x > box0.left + box0.width * 0.2 &&
        pointer.x < box0.left + box0.width * 0.8 &&
        pointer.y > box0.top;
      if (glow < 0.02) wake.forEach((p) => Object.assign(p, { x: pointer.x, y: pointer.y }));
      const speed = Math.hypot(pointer.x - wake[0].x, pointer.y - wake[0].y);
      wake.forEach((p, i) => {
        const ahead = i === 0 ? pointer : wake[i - 1];
        const k = 1 - Math.exp(-dt * (i === 0 ? 16 : 11));
        p.x += (ahead.x - p.x) * k;
        p.y += (ahead.y - p.y) * k;
      });
      const wanted = over ? 0.45 + 0.55 * Math.min(1, speed / 60) : 0;
      glow += (wanted - glow) * (1 - Math.exp(-dt * (wanted > glow ? 9 : 2.5)));

      if (home > 0 ? arrive > 0 && !calm : dissolve < 1 && develop > 0) {
        gl.useProgram(picture);
        shared(photoU);
        portrait(photoU);
        gl.uniform2f(photoU("uFoot"), narrow ? 0.52 : 0.74, narrow ? 0.8 : 1);
        gl.uniform1i(photoU("uPhoto"), 0);
        gl.bindVertexArray(photoVao);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      /* Bodies of the car and the truck: they hide the road */
      const solid = smooth(0.8, 1, unroll) * (1 - smooth(0, 0.3, account)) * alpha;
      if (land > 0 && home < 1) {
        gl.enable(gl.DEPTH_TEST);
        const hides = smooth(0.8, 1, land) * (1 - smooth(0, 0.25, home)) * 0.94;
        if (hides > 0.02) {
          gl.useProgram(bodies);
          shared(bodyU);
          camera(bodyU);
          gl.uniform2f(bodyU("uBody"), hides, hides);
          gl.bindVertexArray(groundVao);
          gl.drawArrays(gl.TRIANGLES, 0, ground.length / 4);
        }
      } else if (tunnel > 0 && account < 1 && career < 1) {
        gl.enable(gl.DEPTH_TEST);
        if (solid > 0.02) {
          gl.useProgram(bodies);
          shared(bodyU);
          camera(bodyU);
          gl.uniform2f(bodyU("uBody"), solid * 0.94 * (1 - smooth(0.05, 0.6, ghost)), solid * 0.94 * (1 - smooth(0.2, 0.7, enter)));
          gl.bindVertexArray(solidVao);
          gl.drawArrays(gl.TRIANGLES, 0, solids.length / 4);
        }
      }
      gl.depthMask(false);

      gl.useProgram(points);
      shared(pointU);
      portrait(pointU);
      camera(pointU);
      const set = (name: string, value: number): void => gl.uniform1f(pointU(name), value);
      set("uDpr", ratio);
      // Fewer particles carry the same light
      set("uAlpha", alpha * Math.min(1.6, Math.sqrt(60_000 / (count * quality))));
      set("uScale", narrow ? 0.95 : Math.max(1, Math.min(1.5, h / 840)));
      // The same sky in a smaller window would look crowded
      set("uStars", Math.max(0.4, Math.min(1, (w * h) / 1_200_000)));
      set("uTravel", calm ? 0 : scroll / h);
      gl.uniform3fv(pointU("uWake"), wake.flatMap((p, i) => [p.x, p.y, glow * (1 - i / WAKE)]));
      set("uGrow", grow);
      set("uIntro", intro);
      gl.uniform3f(pointU("uJoin"), join[0], join[1], join[2]);
      gl.uniform4f(pointU("uTrunk"), ...layout.trunk);
      set("uNodeX", layout.node);
      gl.uniform3fv(pointU("uEntry"), layout.entry);
      gl.uniform3fv(pointU("uTint"), TINTS);

      // The tangle opens over the whole screen and gathers in the drawing area of the scene
      const gather = smooth(box(work).top - h * 0.7, box(work).top, scroll);
      const area = slots.thesis;
      gl.uniform4f(
        pointU("uSlot"),
        lerp(w * 0.5, area.x, gather),
        lerp(h * 0.5, area.y + rise(work), gather),
        lerp(w * 0.46, area.w, gather),
        lerp(h * 0.42, area.h, gather),
      );
      set("uTangle", tangle);
      set("uPipe", pipe);
      set("uRace", race);
      set("uWeeks", weeks);
      set("uTunnel", tunnel);
      set("uUnroll", unroll);
      set("uDriven", driven);
      set("uGhost", ghost);
      set("uInside", smooth(0.3, 0.8, enter));
      const foot = land > 0 ? stand.y + stand.h + rise(peaks) : slot.y + slot.h + rise(work);
      if (narrow) gl.uniform4f(pointU("uVeil"), w * 9, w * 10, foot + 30, foot - 60);
      else gl.uniform4f(pointU("uVeil"), w * 0.36, w * 0.56, h * 9, h * 10);

      const plot = account > 0 ? chart?.box() : null;
      set("uAccount", plot ? account : 0);
      if (chart && plot) {
        gl.uniform4f(pointU("uPlot"), plot.left, plot.right, plot.target, plot.loss);
        gl.uniform3f(pointU("uLevel"), chart.start, Number(chart.hasTarget), Number(trades));
      }
      gl.uniform1i(pointU("uCurve"), 3);

      set("uFan", fan);
      set("uBend", bend * bend * (3 - 2 * bend));
      gl.uniform1i(pointU("uPathsA"), 1);
      gl.uniform1i(pointU("uPathsB"), 2);
      gl.uniform3f(pointU("uFanCam"), fanCam.x, fanCam.y, fanCam.size);
      gl.uniform2f(pointU("uFanRot"), fanCam.yaw, fanCam.pitch);

      set("uPath", career);
      gl.uniform4fv(pointU("uBar"), timeline.bar);
      gl.uniform4fv(pointU("uLook"), timeline.look);
      gl.uniform4f(pointU("uLine"), ...timeline.line);
      set("uThick", timeline.thick);
      set("uLand", land);
      gl.uniform4fv(
        pointU("uPeak"),
        PEAKS.flatMap((p, i) => [p.x, p.z, 1 - smooth(0.2, 0.8, Math.abs(tour - i)), PEAK_TINTS[i]]),
      );
      set("uHome", home);
      gl.bindVertexArray(pointVao);
      gl.drawArrays(gl.POINTS, 0, Math.floor(count * quality));
    },
  };
  return journey;
}
