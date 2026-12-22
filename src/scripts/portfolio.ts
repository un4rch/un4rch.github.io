import { cvPath, projects, type L10n, type Lang } from "../data/profile";
import type { TrackRecord } from "../lib/ftmo";
import { simulateChallenge } from "./record-viz";

type DragKey = "skills" | "proj" | "record";
type ShapeKey = "stars" | "strands" | "proj0" | "proj1" | "record" | "helix" | "skills" | "orbit";
type ActiveShape = ShapeKey | "proj";

/** Section ids in page order: they drive the scroll morph of the 3D manifold. */
const CHAPTERS = ["top", "about", "record", "projects", "path", "skills", "contact"] as const;
type Chapter = (typeof CHAPTERS)[number];

interface ChapterCam {
  shape: ActiveShape;
  cx: number;
  cy: number;
  sc: number;
  yaw: number;
  pitch: number;
  wireU: number;
  wireV: number;
  dotA: number;
}

const $ = <T extends Element = HTMLElement>(s: string): T | null => document.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...document.querySelectorAll<T>(s)];

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let lang: Lang = "en";

const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number): number =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
const ease = (t: number): number => t * t * (3 - 2 * t);
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
const smoothstep = (e0: number, e1: number, x: number): number => ease(clamp((x - e0) / (e1 - e0)));

const rng = (seed: number): (() => number) => () =>
  (seed = (seed * 16807) % 2147483647) / 2147483647;
const gauss = (r: () => number): number =>
  Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());

function fit(c: HTMLCanvasElement): [CanvasRenderingContext2D | null, number, number] {
  const d = Math.min(window.devicePixelRatio || 1, 2);
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (!w || !h) return [null, 0, 0];
  const rw = Math.round(w * d);
  const rh = Math.round(h * d);
  if (c.width !== rw || c.height !== rh) {
    c.width = rw;
    c.height = rh;
  }
  const x = c.getContext("2d");
  if (!x) return [null, 0, 0];
  x.setTransform(d, 0, 0, d, 0, 0);
  x.clearRect(0, 0, w, h);
  return [x, w, h];
}

/* =========================================================================
   1. NAVIGATION, SCROLLSPY, CHAPTER RAIL & MOBILE DRAWER
   ========================================================================= */
const navLinks = $$<HTMLAnchorElement>(".links a[data-sec]");
const railLinks = $$<HTMLAnchorElement>(".rail a[data-rail]");
const railProg = $<HTMLElement>("#rail-prog");
const heroStage = $<HTMLElement>("#hero-stage");

const onScrollChrome = (): void => {
  document.body.classList.toggle("scrolled", window.scrollY > 28);
  const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  if (railProg) railProg.style.transform = `scaleY(${clamp(window.scrollY / maxS)})`;
  if (!calm && heroStage) {
    const p = clamp(window.scrollY / (window.innerHeight * 0.78));
    heroStage.style.transform = `translateY(${(-p * 52).toFixed(1)}px)`;
    heroStage.style.opacity = String(1 - ease(p) * 0.85);
  }
};
window.addEventListener("scroll", onScrollChrome, { passive: true });
onScrollChrome();

const spyIo = new IntersectionObserver(
  (entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const id = e.target.id;
      navLinks.forEach((a) => a.classList.toggle("active", a.dataset.sec === id));
      railLinks.forEach((a) => a.classList.toggle("active", a.dataset.rail === id));
    });
  },
  { rootMargin: "-42% 0px -48% 0px", threshold: 0 },
);
$$<HTMLElement>("main section[id]").forEach((s) => spyIo.observe(s));

const burger = $<HTMLButtonElement>("#burger");
const drawer = $<HTMLElement>("#mobile-drawer");
function setDrawer(open: boolean): void {
  if (!burger || !drawer) return;
  burger.setAttribute("aria-expanded", String(open));
  drawer.classList.toggle("open", open);
  drawer.setAttribute("aria-hidden", String(!open));
  document.body.style.overflow = open ? "hidden" : "";
  if (open) drawer.querySelector<HTMLAnchorElement>("a")?.focus();
}
if (burger && drawer) {
  burger.onclick = () => setDrawer(!drawer.classList.contains("open"));
  $$<HTMLAnchorElement>("#mobile-drawer a").forEach((a) => {
    a.onclick = () => setDrawer(false);
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && drawer.classList.contains("open")) {
      setDrawer(false);
      burger.focus();
    }
  });
}

/* =========================================================================
   2. PROJECTS INTERACTIVE SHOWCASE
   ========================================================================= */
// One 3D shape (proj0, proj1) and caption per entry of `projects`
const PROJECT_CAPTIONS: L10n[] = [
  {
    en: "<strong>MLOPS PIPELINE 3D</strong> · from repository to governed inference",
    es: "<strong>PIPELINE MLOPS 3D</strong> · del repositorio a la inferencia gobernada",
  },
  {
    en: "<strong>LOSS SURFACE 3D</strong> · gradient path of an attack · illustrative",
    es: "<strong>SUPERFICIE DE PÉRDIDA 3D</strong> · ruta de un ataque por gradiente · ilustrativa",
  },
];

let activeProj = 0;
const projW: [number, number] = [1, 0];

function updateProjCaption(): void {
  const cap = $<HTMLElement>("#proj-caption");
  if (cap) cap.innerHTML = PROJECT_CAPTIONS[activeProj][lang];
}

function renderProjects(): void {
  const list = $<HTMLElement>("#proj-list");
  if (!list) return;
  const [p, m, o] = lang === "en" ? ["PROBLEM", "METHOD", "RESULT"] : ["PROBLEMA", "MÉTODO", "RESULTADO"];
  list.innerHTML = projects
    .map((pr, idx) => {
      return `<article class="proj-row${idx === activeProj ? " active" : ""}" data-proj="${idx}">
      <button type="button" class="proj-trigger" aria-expanded="${idx === activeProj}">
        <span class="proj-title-wrap">
          <span class="proj-num">0${idx + 1}</span>
          <span class="proj-name">${pr.title[lang]}</span>
        </span>
        <span class="tag">${pr.tag[lang]}</span>
      </button>
      <div class="proj-body"><div class="proj-inner"><div class="proj-content">
        <dl class="proj-dl">
          <div><dt>${p}</dt><dd>${pr.problem[lang]}</dd></div>
          <div><dt>${m}</dt><dd>${pr.method[lang]}</dd></div>
          <div><dt>${o}</dt><dd>${pr.result[lang]}</dd></div>
        </dl>
        <div class="proj-foot">
          <div class="chips" style="margin-top:0">${pr.stack.map((s) => `<span class="chip sm">${s}</span>`).join("")}</div>
          <a class="proj-link" href="${pr.href}" target="_blank" rel="noopener">${pr.link[lang]} →</a>
        </div>
      </div></div></div>
    </article>`;
    })
    .join("");

  $$<HTMLElement>("#proj-list .proj-row").forEach((row) => {
    const idx = Number(row.dataset.proj ?? 0);
    const trigger = row.querySelector<HTMLButtonElement>(".proj-trigger");
    if (!trigger) return;
    trigger.onclick = () => {
      if (activeProj === idx) return;
      activeProj = idx;
      $$<HTMLElement>("#proj-list .proj-row").forEach((r, k) => {
        r.classList.toggle("active", k === idx);
        r.querySelector<HTMLButtonElement>(".proj-trigger")?.setAttribute("aria-expanded", String(k === idx));
      });
      updateProjCaption();
      if (calm) {
        projW[0] = idx === 0 ? 1 : 0;
        projW[1] = idx === 1 ? 1 : 0;
        drawManifold(performance.now());
      }
    };
  });
  updateProjCaption();
}

/* =========================================================================
   3. UNIFIED 3D QUANTITATIVE MANIFOLD ENGINE (#stage)
      625 vertices morphing seamlessly E2E from Hero to Contact
      Shapes: stars -> strands -> record -> proj(0|1) -> helix -> skills -> orbit
   ========================================================================= */
const recordData = JSON.parse($("#ftmo-data")?.textContent ?? "null") as TrackRecord | null;

const G = 25;
const N = G * G;
const rM = rng(29);
const SHAPES: ShapeKey[] = ["stars", "strands", "proj0", "proj1", "record", "helix", "skills", "orbit"];
const POS = Object.fromEntries(SHAPES.map((k) => [k, new Float32Array(N * 3)])) as Record<ShapeKey, Float32Array>;
const setP = (k: ShapeKey, i: number, x: number, y: number, z: number): void => {
  const o = i * 3;
  POS[k][o] = x;
  POS[k][o + 1] = y;
  POS[k][o + 2] = z;
};

const vDelay = new Float32Array(N);
const vPhase = new Float32Array(N);
const vTier = new Float32Array(N);

const DUST_N = 150;
const dust: [number, number, number, number][] = Array.from({ length: DUST_N }, () => [
  rM(),
  rM(),
  rM(),
  rM() * Math.PI * 2,
]);

// Same order as `skills` in profile.ts
const SKILL_PEAKS: [number, number, number, string, string][] = [
  [0.54, -0.46, 0.8, "Finance", "Finanzas"],
  [-0.54, -0.5, 0.74, "AI", "IA"],
  [0.54, 0.52, 0.66, "Engineering", "Ingeniería"],
  [-0.48, 0.52, 0.56, "Math", "Mates"],
];
let activePeak = -1;
const peakBoost: [number, number, number, number] = [1, 1, 1, 1];

$$<HTMLElement>(".skill[data-peak]").forEach((el) => {
  const idx = Number(el.dataset.peak ?? -1);
  const on = () => {
    activePeak = idx;
    el.classList.add("lit");
    if (calm) {
      peakBoost[idx] = 1.28;
      drawManifold(performance.now());
    }
  };
  const off = () => {
    if (activePeak === idx) activePeak = -1;
    el.classList.remove("lit");
    if (calm) {
      peakBoost[idx] = 1;
      drawManifold(performance.now());
    }
  };
  el.onpointerenter = el.onfocus = on;
  el.onpointerleave = el.onblur = off;
});

// About: each stage of the bio joins as a strand and stays in the same cable
const STRANDS: { label: L10n; year: number; rgb: string; rows: [number, number]; x0: number; y0: number; join: number }[] = [
  { label: { en: "Engineering", es: "Ingeniería" }, year: 2019, rgb: "226,236,248", rows: [0, 8], x0: -1.2, y0: 0, join: -1.2 },
  { label: { en: "AI", es: "IA" }, year: 2024, rgb: "127,200,255", rows: [9, 16], x0: -0.72, y0: -0.8, join: 0.02 },
  { label: { en: "Markets", es: "Mercados" }, year: 2025, rgb: "242,198,99", rows: [17, 24], x0: -0.26, y0: 0.8, join: 0.52 },
];
const STRAND_END = 1.2;
const strandOf = (row: number): number => STRANDS.findIndex(({ rows }) => row <= rows[1]);
function strandPoint(row: number, prog: number): [number, number, number] {
  const idx = strandOf(row);
  const { rows, x0, y0, join } = STRANDS[idx];
  const k = ((row - rows[0]) / (rows[1] - rows[0])) * 2 - 1;
  const px = lerp(x0, STRAND_END, prog);
  const joined = join <= x0 ? 1 : smoothstep(x0, join, px);
  const along = (px + STRAND_END) / (2 * STRAND_END);
  const angle = (idx * Math.PI * 2) / 3 + along * 9;
  const radius = lerp(0.2, 0.075, along) * smoothstep(0.05, 0.5, along);
  const spread = lerp(0.17, 0.03, smoothstep(x0, STRAND_END * 0.9, px)) * (1 + 0.25 * Math.sin(px * 7 + k * 5));
  return [
    px,
    lerp(y0, Math.cos(angle) * radius, joined) + k * spread,
    Math.sin(angle) * radius * joined + (1 - k * k) * spread,
  ];
}

// Seed picked so the 25 paths split like the long-run simulation does (84% reach the target)
const challenge = simulateChallenge(
  { targetPct: recordData?.targetPct ?? 10, maxLossPct: recordData?.maxLossPct ?? -10 },
  G,
  rng(160),
);

const PIPE_STAGES: [number, string][] = [
  [-1, "Repos"],
  [-0.5, "DevOps"],
  [0, "Azure ML"],
  [0.5, "MLflow"],
  [1, "Teradata"],
].map(([k, name]) => [(k as number) * (5 / 6), name as string]);
const pipeRadius = (u: number): number =>
  PIPE_STAGES.reduce((sum, [s]) => sum + 0.27 * Math.exp(-((u - s) ** 2) * 60), 0.09);

// Illustrative loss landscape and a real gradient descent over it
const lossHeight = (u: number, v: number): number =>
  0.72 * Math.exp(-((u + 0.5) ** 2 + (v + 0.3) ** 2) * 2.6) -
  0.62 * Math.exp(-((u - 0.52) ** 2 + (v - 0.34) ** 2) * 2.8) +
  0.05 * Math.sin(u * 5) * Math.cos(v * 4);
const lossPoint = (u: number, v: number): [number, number, number] => [u * 1.05, 0.02 - lossHeight(u, v) * 0.95, v * 1.05];
const attackPath: [number, number, number][] = [];
{
  let u = -0.42;
  let v = -0.3;
  for (let step = 0; step < 90; step++) {
    if (step % 3 === 0) attackPath.push(lossPoint(u, v));
    const gu = (lossHeight(u + 1e-3, v) - lossHeight(u - 1e-3, v)) / 2e-3;
    const gv = (lossHeight(u, v + 1e-3) - lossHeight(u, v - 1e-3)) / 2e-3;
    u -= gu * 0.035;
    v -= gv * 0.035;
  }
}

{
  for (let r = 0; r < G; r++) {
    const v = (r / (G - 1)) * 2 - 1;

    for (let c = 0; c < G; c++) {
      const i = r * G + c;
      const u = (c / (G - 1)) * 2 - 1;
      const prog = c / (G - 1);

      vPhase[i] = rM() * Math.PI * 2;
      vTier[i] = rM();
      vDelay[i] = (c / (G - 1) + r / (G - 1)) * 0.5;

      // 0) stars (Hero)
      setP("stars", i, u * 2.15 + (rM() - 0.5) * 0.32, (rM() * 2 - 1) * 1.45, (rM() * 2 - 1) * 0.9);

      // 1) strands (About)
      setP("strands", i, ...strandPoint(r, prog));

      // 2) skills (Skill Surface 3D)
      const sz = SKILL_PEAKS.reduce(
        (sum, [a, b, m]) => sum + m * Math.exp(-((u - a) ** 2 + (v - b) ** 2) * 6.2),
        0,
      );
      setP("skills", i, u * 1.05, 0.24 - sz, v * 1.05);

      // 3) proj0 (MLOps pipeline: one bead per platform stage)
      const ang = (r / (G - 1)) * Math.PI * 2;
      const pipeR = pipeRadius(u);
      setP("proj0", i, u * 1.18, Math.cos(ang) * pipeR, Math.sin(ang) * pipeR);

      // 4) proj1 (Adversarial loss surface)
      setP("proj1", i, ...lossPoint(u, v));

      // 5) record (Track record)
      setP("record", i, ...challenge.point(r, c));

      // 6) helix (Path)
      const theta = v * Math.PI * 1.7 + (c % 2 === 0 ? 0 : Math.PI);
      const radH = 0.14 + Math.abs(u) * 0.09;
      setP("helix", i, Math.cos(theta + u * 0.32) * radH, v * 1.38, Math.sin(theta + u * 0.32) * radH);

      // 7) orbit (Contact)
      const oAng = (c / G) * Math.PI * 2 + v * 0.65;
      const oRad = 1.06 + (r / (G - 1)) * 0.72;
      const oTilt = Math.sin(oAng * 2 + v) * 0.16;
      setP("orbit", i, Math.cos(oAng) * oRad, Math.sin(oAng) * oRad * 0.92, oTilt);
    }
  }

}

// Scoped interactive 3D drag orbit per showcase
const dragState: Record<DragKey, { yaw: number; pitch: number }> = {
  skills: { yaw: 0, pitch: 0 },
  proj: { yaw: 0, pitch: 0 },
  record: { yaw: 0, pitch: 0 },
};
// The Monte Carlo only reads from the front (time runs left to right), so it tilts and springs back
const DRAG_LIMIT: Record<DragKey, { yaw: number; pitch: number }> = {
  skills: { yaw: Infinity, pitch: 0.35 },
  proj: { yaw: Infinity, pitch: 0.35 },
  record: { yaw: 0.35, pitch: 0.14 },
};
const within = (v: number, limit: number): number => Math.max(-limit, Math.min(limit, v));
let drag: { key: DragKey; x: number; y: number } | null = null;
const dragTargets: [string, DragKey][] = [
  ["#anchor-skills", "skills"],
  ["#anchor-projects", "proj"],
  ["#anchor-record", "record"],
];
dragTargets.forEach(([sel, key]) => {
  const el = $<HTMLElement>(sel);
  if (!el) return;
  el.onpointerdown = (e) => {
    drag = { key, x: e.clientX, y: e.clientY };
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (!drag || drag.key !== key) return;
    const state = dragState[key];
    state.yaw = within(state.yaw + (e.clientX - drag.x) * 0.0085, DRAG_LIMIT[key].yaw);
    state.pitch = within(state.pitch + (e.clientY - drag.y) * 0.004, DRAG_LIMIT[key].pitch);
    drag = { key, x: e.clientX, y: e.clientY };
    if (calm) drawManifold(performance.now());
  };
  el.onpointerup = el.onpointercancel = () => {
    drag = null;
    if (calm) drawManifold(performance.now());
  };
});

// Pointer tracking for Hero constellation
const mouse = { x: -1e4, y: -1e4, sx: 0, sy: 0, k: 0 };
const fine = window.matchMedia("(pointer: fine)").matches && !calm;
if (fine) {
  window.addEventListener(
    "pointermove",
    (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    },
    { passive: true },
  );
  document.documentElement.addEventListener("pointerleave", () => {
    mouse.x = -1e4;
  });
}

const anchors = {
  about: $<HTMLElement>("#anchor-about"),
  skills: $<HTMLElement>("#anchor-skills"),
  projects: $<HTMLElement>("#anchor-projects"),
  record: $<HTMLElement>("#anchor-record"),
  contact: $<HTMLElement>(".contact-box"),
};

function slotRect(el: HTMLElement | null, fallbackX: number, fallbackY: number, fallbackS: number) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!el) return { cx: fallbackX * w, cy: fallbackY * h, sc: fallbackS };
  const r = el.getBoundingClientRect();
  const slotY = r.top + r.height * 0.46;
  // Stacked layout: let the shape scroll away with its slot instead of floating behind the text
  const cy = w <= 860 ? slotY : Math.max(h * 0.22, Math.min(h * 0.8, slotY));
  const cx = r.left + r.width * 0.5;
  const sc = Math.min(r.width * 0.36, r.height * 0.44);
  return { cx, cy, sc: Math.max(95, sc) };
}

function chapterState(chapter: Chapter, w: number, h: number, time: number): ChapterCam {
  const narrow = w <= 860;
  const tSlow = calm ? 0 : time * 0.00032;

  if (chapter === "top") {
    return {
      shape: "stars",
      cx: w * 0.5,
      cy: h * 0.5,
      sc: Math.min(w, h) * 0.42,
      yaw: 0,
      pitch: 0,
      wireU: 0,
      wireV: 0,
      dotA: 0.58,
    };
  }
  if (chapter === "about") {
    const s = slotRect(anchors.about, 0.72, 0.5, Math.min(w, h) * 0.24);
    return {
      shape: "strands",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * (narrow ? 0.96 : 1.06),
      yaw: -0.14 + Math.sin(tSlow * 0.8) * 0.04,
      pitch: 0.1,
      wireU: 1.0,
      wireV: 0,
      dotA: 0.24,
    };
  }
  if (chapter === "skills") {
    const s = slotRect(anchors.skills, 0.3, 0.54, Math.min(w, h) * 0.24);
    return {
      shape: "skills",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * (narrow ? 0.95 : 1.02),
      yaw: 0.44 + Math.sin(tSlow * 0.9) * 0.22 + dragState.skills.yaw,
      pitch: 0.48 + dragState.skills.pitch,
      wireU: 1.0,
      wireV: 1.0,
      dotA: 0.16,
    };
  }
  if (chapter === "projects") {
    const s = slotRect(anchors.projects, 0.72, 0.54, Math.min(w, h) * 0.24);
    const pitch = projW[0] * 0.2 + projW[1] * 0.5;
    const yawBase = projW[0] * -0.24 + projW[1] * 0.3;
    return {
      shape: "proj",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * (narrow ? 0.96 : 1.02),
      yaw: yawBase + Math.sin(tSlow * 0.8) * 0.06 + dragState.proj.yaw,
      pitch: pitch + dragState.proj.pitch,
      wireU: 1.0,
      wireV: 1.0,
      dotA: 0.2,
    };
  }
  if (chapter === "record") {
    const s = slotRect(anchors.record, 0.22, 0.54, Math.min(w, h) * 0.22);
    return {
      shape: "record",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * 1.02,
      yaw: -0.16 + Math.sin(tSlow * 0.65) * 0.08 + dragState.record.yaw,
      pitch: 0.2 + dragState.record.pitch,
      wireU: 1.0,
      wireV: 0,
      dotA: 0,
    };
  }
  if (chapter === "path") {
    return {
      shape: "helix",
      cx: w * 0.5,
      cy: h * 0.52,
      sc: Math.min(w, h) * (narrow ? 0.18 : 0.27),
      yaw: 0,
      pitch: 0.08,
      wireU: narrow ? 0.08 : 0.22,
      wireV: narrow ? 0.05 : 0.15,
      dotA: narrow ? 0.05 : 0.14,
    };
  }
  const cr = anchors.contact ? anchors.contact.getBoundingClientRect() : null;
  const cx = cr ? cr.left + cr.width * 0.5 : w * 0.5;
  const cy = cr ? cr.top + cr.height * 0.5 : h * 0.5;
  const minR = cr
    ? Math.max(cr.width * 0.5 + (narrow ? 28 : 68), cr.height * 0.5 + (narrow ? 48 : 78))
    : Math.min(w, h) * 0.32;
  return {
    shape: "orbit",
    cx,
    cy,
    sc: minR / 1.04,
    yaw: Math.sin(tSlow * 0.5) * 0.06,
    pitch: Math.cos(tSlow * 0.4) * 0.04,
    wireU: 0,
    wireV: 0,
    dotA: 0.44,
  };
}

function sampleShape(shapeName: ActiveShape, i: number, out: [number, number, number], time: number): void {
  if (shapeName === "proj") {
    const o = i * 3;
    for (let k = 0; k < 3; k++) out[k] = POS.proj0[o + k] * projW[0] + POS.proj1[o + k] * projW[1];
    return;
  }
  const arr = POS[shapeName];
  const o = i * 3;
  out[0] = arr[o];
  out[1] = arr[o + 1];
  out[2] = arr[o + 2];

  if (shapeName === "helix" && !calm) {
    const spin = time * 0.00022 + window.scrollY * 0.001;
    const cs = Math.cos(spin);
    const sn = Math.sin(spin);
    const rx = out[0] * cs - out[2] * sn;
    const rz = out[0] * sn + out[2] * cs;
    out[0] = rx;
    out[2] = rz;
  }
  if (shapeName === "skills") {
    const r = Math.floor(i / G);
    const c = i % G;
    const u = (c / (G - 1)) * 2 - 1;
    const v = (r / (G - 1)) * 2 - 1;
    let delta = 0;
    for (let k = 0; k < 4; k++) {
      if (Math.abs(peakBoost[k] - 1) > 0.002) {
        const [a, b, m] = SKILL_PEAKS[k];
        delta += m * (peakBoost[k] - 1) * Math.exp(-((u - a) ** 2 + (v - b) ** 2) * 6.2);
      }
    }
    out[1] -= delta;
  }
}

let smoothY = window.scrollY;
const sections = CHAPTERS.map((id) => $<HTMLElement>(`#${id}`));

function getScrollBlend(): { a: Chapter; b: Chapter; t: number } {
  if (calm) smoothY = window.scrollY;
  else {
    const diff = window.scrollY - smoothY;
    smoothY = Math.abs(diff) < 0.4 ? window.scrollY : smoothY + diff * 0.14;
  }
  const last = CHAPTERS.length - 1;
  const tops = sections.map((el) => el?.offsetTop ?? 0);
  const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  tops[last] = Math.min(tops[last], maxS);
  if (smoothY <= tops[0]) return { a: CHAPTERS[0], b: CHAPTERS[0], t: 0 };
  if (smoothY >= tops[last]) return { a: CHAPTERS[last], b: CHAPTERS[last], t: 0 };
  let idx = 0;
  while (idx < last - 1 && smoothY >= tops[idx + 1]) idx++;
  // Morph over the last screen of each section, so tall ones keep their shape while being read
  const next = tops[idx + 1];
  const L = Math.max(1, Math.min(window.innerHeight, next - tops[idx]));
  const hold = L * 0.14;
  const raw = clamp((smoothY - (next - L) - hold) / Math.max(1, L - 2 * hold));
  return { a: CHAPTERS[idx], b: CHAPTERS[idx + 1], t: raw };
}

const SX = new Float32Array(N);
const SY = new Float32Array(N);
const SZ = new Float32Array(N);
const SELEV = new Float32Array(N);
const tmpA: [number, number, number] = [0, 0, 0];
const tmpB: [number, number, number] = [0, 0, 0];
const ACC = "127,200,255";
const FAIL = "248,122,122";
const stageCanvas = $<HTMLCanvasElement>("#stage");

function project3D(
  px: number,
  py: number,
  pz: number,
  cx: number,
  cy: number,
  sc: number,
  cyaw: number,
  syaw: number,
  cpitch: number,
  spitch: number,
): [number, number, number] {
  const x1 = px * cyaw - pz * syaw;
  const z1 = px * syaw + pz * cyaw;
  const y2 = py * cpitch - z1 * spitch;
  const z2 = py * spitch + z1 * cpitch;
  const persp = 4.2 / (4.2 - z2 * 0.65);
  return [cx + x1 * sc * persp, cy + y2 * sc * persp, z2];
}

function drawManifold(time: number): void {
  if (!stageCanvas) return;
  const [x, w, h] = fit(stageCanvas);
  if (!x) return;

  for (let k = 0; k < 2; k++) projW[k] += ((k === activeProj ? 1 : 0) - projW[k]) * (calm ? 1 : 0.11);
  for (let k = 0; k < 4; k++) peakBoost[k] += ((k === activePeak ? 1.28 : 1.0) - peakBoost[k]) * (calm ? 1 : 0.14);

  if (drag?.key !== "record") {
    dragState.record.yaw *= calm ? 0 : 0.9;
    dragState.record.pitch *= calm ? 0 : 0.9;
  }

  // 1) Persistent deep-space dust
  for (let i = 0; i < DUST_N; i++) {
    const [dx, dy, tier, ph] = dust[i];
    const tw = calm ? 0.14 : 0.08 + 0.16 * Math.abs(Math.sin(time / 1900 + ph));
    const sz = tier > 0.8 ? 1.5 : 1.0;
    x.fillStyle = tier > 0.75 ? `rgba(${ACC},${tw})` : `rgba(255,255,255,${tw})`;
    x.fillRect(dx * w, dy * h, sz, sz);
  }

  const { a, b, t } = getScrollBlend();
  const te = ease(t);
  const stA = chapterState(a, w, h, time);
  const stB = chapterState(b, w, h, time);

  const cx = lerp(stA.cx, stB.cx, te);
  const cy = lerp(stA.cy, stB.cy, te);
  const sc = lerp(stA.sc, stB.sc, te);
  const yaw = lerpAngle(stA.yaw, stB.yaw, te);
  const pitch = lerpAngle(stA.pitch, stB.pitch, te);
  // On phones the Path helix sits right behind the text: brighten late, fade early
  let tb = te;
  if (w <= 860 && a === "path") tb = te ** 3;
  if (w <= 860 && b === "path") tb = 1 - (1 - te) ** 3;
  const wireU = lerp(stA.wireU, stB.wireU, tb);
  const wireV = lerp(stA.wireV, stB.wireV, tb);
  const dotA = lerp(stA.dotA, stB.dotA, tb);

  const weight = (chapter: Chapter): number => (a === chapter ? 1 - te : 0) + (b === chapter ? te : 0);
  const wHero = weight("top");
  const wAbout = weight("about");
  const wSkills = weight("skills");
  const wProj = weight("projects");
  const wRec = weight("record");
  const wOrbit = weight("contact");

  const cyaw = Math.cos(yaw);
  const syaw = Math.sin(yaw);
  const cpitch = Math.cos(pitch);
  const spitch = Math.sin(pitch);

  const on = fine && mouse.x > -1e3;
  mouse.k += ((on ? 1 : 0) - mouse.k) * 0.12;
  if (on) {
    if (mouse.k < 0.02) {
      mouse.sx = mouse.x;
      mouse.sy = mouse.y;
    }
    mouse.sx += (mouse.x - mouse.sx) * 0.18;
    mouse.sy += (mouse.y - mouse.sy) * 0.18;
  }
  const near: number[] = [];

  // 2) Morph & project all 625 vertices
  for (let i = 0; i < N; i++) {
    sampleShape(stA.shape, i, tmpA, time);
    if (a === b) {
      tmpB[0] = tmpA[0];
      tmpB[1] = tmpA[1];
      tmpB[2] = tmpA[2];
    } else {
      sampleShape(stB.shape, i, tmpB, time);
    }
    const ti = a === b ? 0 : ease(clamp((t - vDelay[i] * 0.14) / 0.86));
    const rIdx = Math.floor(i / G);
    const cIdx = i % G;
    const uN = (cIdx / (G - 1)) * 2 - 1;
    const vN = (rIdx / (G - 1)) * 2 - 1;
    const wave = a === b ? 0 : Math.sin(ti * Math.PI) * 0.025;
    let px = lerp(tmpA[0], tmpB[0], ti) + Math.sin(vN * 2.0) * wave;
    let py = lerp(tmpA[1], tmpB[1], ti) + Math.cos(uN * 2.0) * wave * 0.7;
    const pz = lerp(tmpA[2], tmpB[2], ti);

    if (wHero > 0.02 && !calm) {
      px += Math.sin(time / 4400 + vPhase[i]) * 0.016 * wHero;
      py += Math.cos(time / 4900 + vPhase[i]) * 0.016 * wHero;
    }
    if (wOrbit > 0.05 && !calm) {
      const spin = time * 0.00008 * wOrbit;
      const cs = Math.cos(spin);
      const sn = Math.sin(spin);
      const rx = px * cs - py * sn;
      const ry = px * sn + py * cs;
      px = rx;
      py = ry;
    }

    const [sx, sy, sz] = project3D(px, py, pz, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    SX[i] = sx;
    SY[i] = sy;
    SZ[i] = sz;
    SELEV[i] = clamp(0.5 - py * 0.78 + sz * 0.22);

    if (wHero > 0.35 && mouse.k > 0.02) {
      const dx = mouse.sx - sx;
      const dy = mouse.sy - sy;
      const d = Math.hypot(dx, dy);
      if (d < 115) {
        const pull = (1 - d / 115) * 0.045 * mouse.k * wHero;
        SX[i] += dx * pull;
        SY[i] += dy * pull;
        near.push(i);
      }
    }
  }

  // 3) Contact 3D concentric orbital rings
  const dOrb = smoothstep(0.6, 0.98, wOrbit);
  if (dOrb > 0.01) {
    [1.02, 1.34, 1.66].forEach((mult, idx) => {
      x.beginPath();
      x.ellipse(cx, cy, sc * mult, sc * mult * 0.92, 0, 0, Math.PI * 2);
      x.strokeStyle = `rgba(${ACC},${(0.14 - idx * 0.032) * dOrb})`;
      x.lineWidth = 1;
      x.stroke();
    });
  }

  // 4) Longitudinal wires
  const cleanWireU = wireU * smoothstep(0.58, 0.96, 1 - wHero);
  const tint = (row: number): string | null => {
    if (wAbout > 0.55) return STRANDS[strandOf(row)].rgb;
    return wRec > 0.55 && challenge.failed[row] ? FAIL : null;
  };
  if (cleanWireU > 0.015) {
    for (let r = 0; r < G; r++) {
      const rgb = tint(r);
      const failed = rgb === FAIL;
      for (let c = 0; c < G - 1; c++) {
        const i0 = r * G + c;
        const i1 = i0 + 1;
        const zm = failed ? 1 : (SELEV[i0] + SELEV[i1]) * 0.5;
        // Track record: paths fade in from the common start, so the outcome stands out
        const fade = lerp(1, (failed ? 0.3 : 0.14) + 0.76 * (c / (G - 2)) ** 1.4, wRec);
        const al = (rgb ? 0.2 + 0.44 * zm : 0.11 + 0.44 * zm) * cleanWireU * fade;
        x.beginPath();
        x.moveTo(SX[i0], SY[i0]);
        x.lineTo(SX[i1], SY[i1]);
        x.strokeStyle = `rgba(${rgb ?? `${Math.round(100 + 100 * zm)},${Math.round(172 + 68 * zm)},255`},${al})`;
        x.lineWidth = 0.7 + 0.68 * zm;
        x.stroke();
      }
    }
  }

  // 4b) About and Track Record: labels that explain the shape
  type Label = { at: [number, number, number]; text: string; rgb?: string; align?: CanvasTextAlign; below?: boolean };
  const drawLabels = (labels: Label[], alpha: number): void => {
    x.font = `500 ${sc < 130 ? 10 : 11.5}px "JetBrains Mono", Consolas, monospace`;
    for (const { at, text, rgb = "255,255,255", align = "center", below } of labels) {
      const [lx, py] = project3D(...at, cx, cy, sc, cyaw, syaw, cpitch, spitch);
      const ly = py + (below ? 22 : -12);
      x.textAlign = align;
      x.lineWidth = 4;
      x.lineJoin = "round";
      x.strokeStyle = `rgba(4,6,12,${0.85 * alpha})`;
      x.strokeText(text, lx, ly);
      x.fillStyle = `rgba(${rgb},${0.92 * alpha})`;
      x.fillText(text, lx, ly);
    }
  };
  const dAbout = smoothstep(0.64, 0.96, wAbout);
  if (dAbout > 0.02) {
    drawLabels(
      STRANDS.map(({ label, year, rgb, x0, y0 }) => ({
        at: [x0, y0 - 0.17, 0],
        text: `${year} ${label[lang]}`,
        rgb,
        align: "left",
      })),
      dAbout,
    );
    drawLabels([{ at: [STRAND_END, -0.09, 0], text: lang === "en" ? "today" : "hoy" }], dAbout);
    const [ex, ey] = project3D(STRAND_END, 0, 0, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    const glow = x.createRadialGradient(ex, ey, 0, ex, ey, 18);
    glow.addColorStop(0, `rgba(255,255,255,${0.95 * dAbout})`);
    glow.addColorStop(0.25, `rgba(${ACC},${0.55 * dAbout})`);
    glow.addColorStop(1, `rgba(${ACC},0)`);
    x.fillStyle = glow;
    x.beginPath();
    x.arc(ex, ey, 18, 0, Math.PI * 2);
    x.fill();
  }
  const dRec = smoothstep(0.64, 0.96, wRec);
  if (dRec > 0.02) {
    for (const { corners, failed } of challenge.limits) {
      x.beginPath();
      for (const corner of corners) {
        const [px, py] = project3D(...corner, cx, cy, sc, cyaw, syaw, cpitch, spitch);
        x.lineTo(px, py);
      }
      x.closePath();
      x.fillStyle = `rgba(${failed ? FAIL : ACC},${0.1 * dRec})`;
      x.fill();
    }
    challenge.failed.forEach((failed, row) => {
      const end = row * G + G - 1;
      x.fillStyle = `rgba(${failed ? FAIL : ACC},${dRec})`;
      x.beginPath();
      x.arc(SX[end], SY[end], failed ? 3.4 : 2.6, 0, Math.PI * 2);
      x.fill();
    });
    drawLabels(
      challenge.labels.map(({ text, failed, ...label }) => ({ ...label, text: text[lang], rgb: failed ? FAIL : ACC })),
      dRec,
    );
  }

  // 5) Transverse wires
  const cleanWireV = wireV * smoothstep(0.55, 0.95, 1 - wHero);
  if (cleanWireV > 0.015) {
    for (let c = 0; c < G; c++) {
      for (let r = 0; r < G - 1; r++) {
        const i0 = r * G + c;
        const i1 = i0 + G;
        const zm = (SELEV[i0] + SELEV[i1]) * 0.5;
        const al = (0.1 + 0.44 * zm) * cleanWireV;
        x.beginPath();
        x.moveTo(SX[i0], SY[i0]);
        x.lineTo(SX[i1], SY[i1]);
        x.strokeStyle = `rgba(${Math.round(100 + 100 * zm)},${Math.round(172 + 68 * zm)},255,${al})`;
        x.lineWidth = 0.7 + 0.6 * zm;
        x.stroke();
      }
    }
  }

  // 7) Projects: pipeline stages and attack path
  const dProj = smoothstep(0.6, 0.95, wProj);
  const dPipe = dProj * smoothstep(0.6, 1, projW[0]);
  if (dPipe > 0.02) {
    x.font = `500 ${sc < 130 ? 9 : 11}px "JetBrains Mono", Consolas, monospace`;
    x.textAlign = "center";
    for (const [u, name] of PIPE_STAGES) {
      const [lx, ly] = project3D(u * 1.18, -pipeRadius(u), 0, cx, cy, sc, cyaw, syaw, cpitch, spitch);
      x.fillStyle = `rgba(255,255,255,${0.86 * dPipe})`;
      x.fillText(name, lx, ly - 14);
    }
    const run = calm ? 1 : (time / 5200) % 1;
    const [rx, ry] = project3D(lerp(-1.18, 1.18, run), 0, 0, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    const glow = x.createRadialGradient(rx, ry, 0, rx, ry, 16);
    glow.addColorStop(0, `rgba(242,198,99,${0.9 * dPipe})`);
    glow.addColorStop(1, "rgba(242,198,99,0)");
    x.fillStyle = glow;
    x.beginPath();
    x.arc(rx, ry, 16, 0, Math.PI * 2);
    x.fill();
  }
  const dAttack = dProj * smoothstep(0.6, 1, projW[1]);
  if (dAttack > 0.02) {
    const pts = attackPath.map(([ax, ay, az]) =>
      project3D(ax, ay - 0.025, az, cx, cy, sc, cyaw, syaw, cpitch, spitch),
    );
    x.strokeStyle = `rgba(242,198,99,${0.9 * dAttack})`;
    x.lineWidth = 1.8;
    x.beginPath();
    pts.forEach(([ax, ay], k) => (k ? x.lineTo(ax, ay) : x.moveTo(ax, ay)));
    x.stroke();
    const start = pts[0];
    const end = pts[pts.length - 1];
    x.font = '500 11px "JetBrains Mono", Consolas, monospace';
    x.textAlign = "center";
    x.fillStyle = `rgba(255,255,255,${0.9 * dAttack})`;
    for (const [[ax, ay], label, dy] of [
      [start, lang === "en" ? "car detected" : "coche detectado", -14],
      [end, lang === "en" ? "car hidden" : "coche oculto", 22],
    ] as [[number, number, number], string, number][]) {
      x.beginPath();
      x.arc(ax, ay, 3.4, 0, Math.PI * 2);
      x.fill();
      x.fillText(label, ax, ay + dy);
    }
  }

  // 8) Manifold vertices
  if (dotA > 0.02) {
    for (let i = 0; i < N; i++) {
      const tier = vTier[i];
      const tw = !calm && i % 3 === 0 ? 0.16 + 0.34 * Math.abs(Math.sin(time / 1600 + vPhase[i])) : 0;
      const al = Math.min(0.88, dotA * (0.45 + 0.55 * SELEV[i]) + tw * (wHero + 0.45 * wOrbit));
      const sz = wHero > 0.4 ? (tier > 0.86 ? 2.1 : tier > 0.48 ? 1.4 : 0.95) : 1.1 + 0.7 * SELEV[i];
      x.fillStyle = tier > 0.78 ? `rgba(${ACC},${al})` : `rgba(255,255,255,${al})`;
      x.fillRect(SX[i] - sz * 0.5, SY[i] - sz * 0.5, sz, sz);
    }
  }

  // 9) Hero constellation
  if (near.length > 1) {
    const lim = Math.min(near.length, 44);
    x.lineWidth = 0.9;
    for (let u = 0; u < lim; u++) {
      for (let v = u + 1; v < lim; v++) {
        const ia = near[u];
        const ib = near[v];
        const d = Math.hypot(SX[ia] - SX[ib], SY[ia] - SY[ib]);
        if (d < 66) {
          x.strokeStyle = `rgba(${ACC},${(1 - d / 66) * 0.28 * mouse.k * wHero})`;
          x.beginPath();
          x.moveTo(SX[ia], SY[ia]);
          x.lineTo(SX[ib], SY[ib]);
          x.stroke();
        }
      }
    }
  }

  // 10) Skills 3D summit markers & floating labels
  const dSk = smoothstep(0.68, 0.98, wSkills);
  if (dSk > 0.02) {
    x.textAlign = "center";
    SKILL_PEAKS.forEach(([pu, pv, , en, es], idx) => {
      const hPeak = SKILL_PEAKS.reduce(
        (sum, [a0, b0, m0], k) => sum + m0 * peakBoost[k] * Math.exp(-((pu - a0) ** 2 + (pv - b0) ** 2) * 6.2),
        0,
      );
      const [px, py] = project3D(pu * 1.05, 0.24 - hPeak, pv * 1.05, cx, cy, sc, cyaw, syaw, cpitch, spitch);
      const lit = idx === activePeak;
      x.beginPath();
      x.arc(px, py, lit ? 5 : 3, 0, Math.PI * 2);
      x.fillStyle = lit ? `rgba(255,255,255,${dSk})` : `rgba(${ACC},${0.95 * dSk})`;
      x.fill();
      if (lit) {
        x.beginPath();
        x.arc(px, py, 11, 0, Math.PI * 2);
        x.strokeStyle = `rgba(${ACC},${0.65 * dSk})`;
        x.lineWidth = 1.4;
        x.stroke();
      }
      x.font = `${lit ? 600 : 500} ${lit ? 13 : 12}px "JetBrains Mono", Consolas, monospace`;
      x.fillStyle = lit ? `rgba(255,255,255,${dSk})` : `rgba(255,255,255,${0.86 * dSk})`;
      x.fillText(lang === "en" ? en : es, px, py - 12);
    });
  }
}

/* =========================================================================
   4. TRACK RECORD (#equity)
   ========================================================================= */
let equityT0 = -1;
let equityInView = false;
let eqHoverIdx = -1;
const eqCanvas = $<HTMLCanvasElement>("#equity");
const eqTip = $<HTMLElement>("#eq-tip");
/** Balance change against the initial balance, in %; one point per closed trade. */
const eqPct = recordData?.curve.map((p) => (p.balance / recordData.initialBalance - 1) * 100) ?? [];
const EQ_PAD = { l: 48, r: 14, t: 12, b: 26 };

const STAGES: Record<string, [string, string]> = {
  challenge: ["FTMO Challenge", "FTMO Challenge"],
  verification: ["FTMO Verification", "Verificación FTMO"],
};
const PRODUCTS: Record<string, string> = { one_step: "1-Step", two_step: "2-Step" };
const STATUSES: Record<string, [string, string]> = {
  ready: ["Ready to start", "Listo para empezar"],
  active: ["Active", "Activo"],
  waiting: ["Waiting", "Esperando"],
  paused: ["Paused", "Pausado"],
  frozen: ["Frozen", "Congelado"],
  ended: ["Ended", "Terminado"],
  deactivated: ["Deactivated", "Desactivado"],
};

const fmtNum = (v: number, digits = 0): string =>
  v.toLocaleString(lang === "en" ? "en-GB" : "es-ES", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: "always",
  } as Intl.NumberFormatOptions);
const fmtPct = (v: number, digits = 1, signed = true): string =>
  `${signed && v > 0 ? "+" : ""}${fmtNum(v, digits).replace("-", "\u2212")}%`;
const fmtDate = (iso: string): string =>
  new Date(iso).toLocaleDateString(lang === "en" ? "en-GB" : "es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const setText = (sel: string, text: string): void => {
  const el = $(sel);
  if (el) el.textContent = text;
};

function updateRecordMetrics(): void {
  if (!recordData) return;
  const r = recordData;
  const L = lang === "en" ? 0 : 1;
  const traded = r.trades > 0;
  const ret = eqPct[eqPct.length - 1] ?? 0;
  let top = r.initialBalance;
  let dd = 0;
  for (const { balance } of r.curve) {
    top = Math.max(top, balance);
    dd = Math.min(dd, (balance / top - 1) * 100);
  }
  const money = `${fmtNum(r.initialBalance)} ${r.currency}`;

  setText("#m-ret", fmtPct(ret));
  setText("#m-dd", fmtPct(dd));
  setText("#m-win", traded && r.winRate !== null ? fmtPct(r.winRate * 100, 0, false) : "–");
  setText("#m-pf", traded && r.profitFactor !== null ? fmtNum(r.profitFactor, 2) : "–");
  setText("#rec-title", STAGES[r.stage]?.[L] ?? "FTMO Account");
  setText("#rec-status", STATUSES[r.status]?.[L] ?? r.status);
  setText(
    "#rec-sub",
    [
      PRODUCTS[r.productLine],
      lang === "en" ? `${money} simulated` : `${money} simulados`,
      lang === "en" ? `updated ${fmtDate(r.updatedAt)}` : `actualizado ${fmtDate(r.updatedAt)}`,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  setText(
    "#rec-rules",
    [
      lang === "en"
        ? `${r.trades} ${r.trades === 1 ? "trade" : "trades"}`
        : `${r.trades} ${r.trades === 1 ? "operación" : "operaciones"}`,
      r.minTradingDays !== null &&
        (lang === "en"
          ? `${r.tradingDays}/${r.minTradingDays} trading days`
          : `${r.tradingDays}/${r.minTradingDays} días operados`),
      `${lang === "en" ? "daily loss limit" : "pérdida diaria máx."} ${fmtPct(r.dailyLossPct, 0)}`,
    ]
      .filter(Boolean)
      .join(" · "),
  );
  const empty = $<HTMLElement>("#eq-empty");
  if (empty) empty.hidden = traded;
  eqCanvas?.setAttribute(
    "aria-label",
    lang === "en" ? `Account balance: ${fmtPct(ret)}` : `Balance de la cuenta: ${fmtPct(ret)}`,
  );
  const recCap = $<HTMLElement>("#rec-caption");
  if (recCap) recCap.innerHTML = challenge.caption[lang];
}

function drawEquity(time: number): void {
  if (!recordData || !eqCanvas || (!equityInView && !calm)) return;
  const [x, w, h] = fit(eqCanvas);
  if (!x) return;
  const { targetPct, maxLossPct } = recordData;
  const lo = Math.min(maxLossPct, ...eqPct) - 2;
  const hi = Math.max(targetPct ?? 0, ...eqPct) + 2.5;
  const n = eqPct.length;

  const pw = w - EQ_PAD.l - EQ_PAD.r;
  const ph = h - EQ_PAD.t - EQ_PAD.b;
  const floorY = EQ_PAD.t + ph;
  const toX = (i: number) => EQ_PAD.l + (n > 1 ? i / (n - 1) : 0) * pw;
  const toY = (v: number) => EQ_PAD.t + (1 - (v - lo) / (hi - lo)) * ph;
  const hLine = (v: number, color: string, dash: number[] = []): void => {
    x.strokeStyle = color;
    x.lineWidth = 1;
    x.setLineDash(dash);
    x.beginPath();
    x.moveTo(EQ_PAD.l, toY(v));
    x.lineTo(w - EQ_PAD.r, toY(v));
    x.stroke();
    x.setLineDash([]);
  };

  x.font = '11px "JetBrains Mono", Consolas, monospace';
  x.textBaseline = "middle";
  x.textAlign = "right";
  const step = hi - lo > 40 ? 10 : 5;
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    hLine(v, v === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.06)", v === 0 ? [4, 5] : []);
    x.fillStyle = "rgba(255,255,255,0.44)";
    x.fillText(fmtPct(v, 0), EQ_PAD.l - 8, toY(v));
  }

  // Account rules: profit target and maximum loss
  x.textAlign = "left";
  x.textBaseline = "bottom";
  if (targetPct !== null) {
    hLine(targetPct, "rgba(127,200,255,0.55)", [6, 5]);
    x.fillStyle = "rgba(127,200,255,0.92)";
    x.fillText(lang === "en" ? "Profit target" : "Objetivo", EQ_PAD.l + 4, toY(targetPct) - 4);
  }
  hLine(maxLossPct, `rgba(${FAIL},0.5)`, [6, 5]);
  x.fillStyle = `rgba(${FAIL},0.92)`;
  x.fillText(lang === "en" ? "Maximum loss" : "Pérdida máxima", EQ_PAD.l + 4, toY(maxLossPct) - 4);

  if (!n) return;
  const prog = calm ? 1 : equityT0 < 0 ? 0 : easeOutCubic(clamp((time - equityT0) / 1050));
  if (prog <= 0) return;
  const shown = Math.max(1, Math.round((n - 1) * prog) + 1);

  if (n > 1) {
    x.textBaseline = "top";
    x.fillStyle = "rgba(255,255,255,0.42)";
    x.textAlign = "left";
    x.fillText(fmtDate(recordData.curve[0].time), EQ_PAD.l, floorY + 8);
    x.textAlign = "right";
    x.fillText(fmtDate(recordData.curve[n - 1].time), w - EQ_PAD.r, floorY + 8);

    const trace = (): void => {
      for (let i = 0; i < shown; i++) x.lineTo(toX(i), toY(eqPct[i]));
    };
    const grad = x.createLinearGradient(0, EQ_PAD.t, 0, floorY);
    grad.addColorStop(0, "rgba(127,200,255,0.22)");
    grad.addColorStop(1, "rgba(127,200,255,0.0)");
    x.beginPath();
    x.moveTo(toX(0), floorY);
    trace();
    x.lineTo(toX(shown - 1), floorY);
    x.closePath();
    x.fillStyle = grad;
    x.fill();

    x.beginPath();
    trace();
    x.strokeStyle = "#7fc8ff";
    x.lineWidth = 2;
    x.stroke();
  }

  x.beginPath();
  x.arc(toX(shown - 1), toY(eqPct[shown - 1]), 3.5, 0, Math.PI * 2);
  x.fillStyle = "#fff";
  x.fill();

  if (eqHoverIdx >= 0 && eqHoverIdx < shown) {
    const hx = toX(eqHoverIdx);
    x.strokeStyle = "rgba(255,255,255,0.28)";
    x.setLineDash([3, 4]);
    x.beginPath();
    x.moveTo(hx, EQ_PAD.t);
    x.lineTo(hx, floorY);
    x.stroke();
    x.setLineDash([]);
    x.beginPath();
    x.arc(hx, toY(eqPct[eqHoverIdx]), 5, 0, Math.PI * 2);
    x.fillStyle = "#7fc8ff";
    x.fill();
    x.strokeStyle = "#fff";
    x.lineWidth = 1.6;
    x.stroke();
  }
}

if (recordData && eqCanvas && eqTip && eqPct.length > 1) {
  eqCanvas.style.cursor = "crosshair";
  eqCanvas.onpointermove = (e) => {
    const r = eqCanvas.getBoundingClientRect();
    const rel = clamp((e.clientX - r.left - EQ_PAD.l) / Math.max(1, r.width - EQ_PAD.l - EQ_PAD.r));
    eqHoverIdx = Math.round(rel * (eqPct.length - 1));
    const date = document.createElement("span");
    date.textContent = fmtDate(recordData.curve[eqHoverIdx].time);
    eqTip.replaceChildren(date, fmtPct(eqPct[eqHoverIdx], 2));
    eqTip.style.left = `${Math.min(r.width - 125, Math.max(EQ_PAD.l, e.clientX - r.left + 12))}px`;
    eqTip.classList.add("show");
    if (calm) drawEquity(performance.now());
  };
  eqCanvas.onpointerleave = () => {
    eqHoverIdx = -1;
    eqTip.classList.remove("show");
    if (calm) drawEquity(performance.now());
  };
}

/* =========================================================================
   5. CV BUTTON, ROLE ROTATOR, I18N & REVEAL / TIMELINES
   ========================================================================= */
$$<HTMLAnchorElement>(".cv").forEach((a) => {
  a.innerHTML = `<span class="dl"><svg class="arrow" viewBox="0 0 16 16"><path d="M8 1v9M4.5 6.5 8 10l3.5-3.5"/></svg><svg class="tray" viewBox="0 0 16 16"><path d="M2 11v3h12v-3"/></svg><svg class="check" viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5"/></svg></span>
    <span class="lbl"><span class="stack"><span data-es="Descargar CV">Download CV</span><span data-es="Obtener PDF · ES">Get the PDF · EN</span><span data-es="CV descargado">CV downloaded</span></span></span>`;
  a.onclick = () => {
    a.classList.add("done");
    window.setTimeout(() => a.classList.remove("done"), 2200);
  };
});

$$<HTMLElement>("[data-es]").forEach((e) => {
  e.dataset.en = e.textContent ?? "";
});

const ROLES: [string, string][] = [
  ["QUANTITATIVE FINANCE.", "FINANZAS CUANTITATIVAS."],
  ["PORTFOLIO MANAGER.", "PORTFOLIO MANAGER."],
];
let roleIx = 0;
const roleEl = $<HTMLElement>("#roleText");
const roleText = (): string => ROLES[roleIx][lang === "en" ? 0 : 1];
const roleFrame = (o: number, y: string, b: number): Keyframe => ({
  opacity: o,
  transform: `translateY(${y})`,
  filter: `blur(${b}px)`,
});
if (!calm && roleEl) {
  window.setInterval(() => {
    const out = roleEl.animate([roleFrame(1, "0", 0), roleFrame(0, "-38%", 6)], {
      duration: 420,
      easing: "ease-in",
      fill: "forwards",
    });
    out.onfinish = () => {
      roleIx = (roleIx + 1) % ROLES.length;
      roleEl.textContent = roleText();
      roleEl.animate([roleFrame(0, "38%", 6), roleFrame(1, "0", 0)], {
        duration: 520,
        easing: "cubic-bezier(0.22,1,0.36,1)",
      });
      out.cancel();
    };
  }, 4200);
}

const langBtn = $<HTMLButtonElement>("#lang");
if (langBtn) {
  langBtn.onclick = () => {
    lang = lang === "en" ? "es" : "en";
    document.documentElement.lang = lang;
    document.title =
      lang === "en" ? "Unai Elorriaga · Quantitative Finance" : "Unai Elorriaga · Finanzas Cuantitativas";
    langBtn.textContent = lang === "en" ? "ES" : "EN";
    $$<HTMLAnchorElement>(".cv").forEach((a) => {
      a.href = cvPath(lang);
    });
    $$<HTMLElement>("[data-es]").forEach((e) => {
      e.textContent = e.dataset[lang] ?? e.textContent;
    });
    if (roleEl) roleEl.textContent = roleText();
    renderProjects();
    updateRecordMetrics();
    if (calm) {
      drawManifold(performance.now());
      drawEquity(performance.now());
    }
  };
}

const revealIo = new IntersectionObserver(
  (entries) =>
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      revealIo.unobserve(e.target);
      e.target.classList.add("on");
    }),
  { threshold: 0.12 },
);
$$<HTMLElement>(".reveal").forEach((e) => revealIo.observe(e));

const recordSection = $<HTMLElement>("#record");
if (recordSection) {
  const recIo = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        equityInView = e.isIntersecting;
        if (e.isIntersecting && equityT0 < 0) equityT0 = performance.now();
      });
    },
    { threshold: 0.08 },
  );
  recIo.observe(recordSection);
}

const timelines = $$<HTMLElement>(".timeline");
function updateTimelines(): void {
  if (calm) return;
  timelines.forEach((el) => {
    const rect = el.getBoundingClientRect();
    const drawn = clamp((window.innerHeight * 0.92 - rect.top) / Math.max(120, el.offsetHeight * 0.85));
    const fill = el.querySelector<HTMLElement>(".tl-fill");
    if (fill) fill.style.transform = `scaleY(${drawn})`;
  });
}

renderProjects();
updateRecordMetrics();

if (calm) {
  equityInView = true;
  drawManifold(performance.now());
  drawEquity(performance.now());
  window.addEventListener("scroll", () => drawManifold(performance.now()), { passive: true });
  window.addEventListener("resize", () => {
    drawManifold(performance.now());
    drawEquity(performance.now());
  });
} else {
  const loop = (time: number) => {
    drawManifold(time);
    drawEquity(time);
    updateTimelines();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
