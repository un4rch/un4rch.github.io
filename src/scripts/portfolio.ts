type Lang = "en" | "es";
type TabKey = "live" | "back";
type DragKey = "skills" | "proj" | "record";
type ShapeKey =
  | "stars"
  | "mc"
  | "skills"
  | "proj0"
  | "proj1"
  | "proj2"
  | "recLive"
  | "recBack"
  | "helix"
  | "orbit";
type ActiveShape = ShapeKey | "proj" | "record";

interface ProjectItem {
  num: string;
  stack: string[];
  href: string;
  capEn: string;
  capEs: string;
  en: [string, string, string, string];
  es: [string, string, string, string];
}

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
  sigA: number;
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
const walk = (seed: number, n: number, mu: number, sd: number): number[] => {
  const r = rng(seed);
  const v: number[] = [100];
  for (let i = 1; i < n; i++) v.push(v[i - 1] * (1 + mu + sd * gauss(r)));
  return v;
};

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
const projects: ProjectItem[] = [
  {
    num: "01",
    stack: ["Python", "SciPy", "SVI"],
    href: "https://github.com/un4rch",
    capEn: "<strong>SVI SURFACE 3D</strong> · strike × maturity · drag to rotate",
    capEs: "<strong>SUPERFICIE SVI 3D</strong> · strike × vencimiento · arrastra para rotar",
    en: ["Volatility surface calibration", "Option prices are noisy", "SVI fit with no-arbitrage checks", "Error by maturity"],
    es: ["Calibración de superficie de volatilidad", "Los precios de opciones tienen ruido", "Ajuste SVI sin arbitraje", "Error por vencimiento"],
  },
  {
    num: "02",
    stack: ["Python", "Statsmodels", "SQL"],
    href: "https://github.com/un4rch",
    capEn: "<strong>COINTEGRATED SPREAD 3D</strong> · ±2σ entry planes · drag to rotate",
    capEs: "<strong>SPREAD COINTEGRADO 3D</strong> · planos ±2σ · arrastra para rotar",
    en: ["Pairs trading engine", "Do spreads really revert?", "Cointegration and walk-forward test", "Performance after costs"],
    es: ["Motor de pairs trading", "¿Revierten de verdad los spreads?", "Cointegración y test walk-forward", "Resultado neto de costes"],
  },
  {
    num: "03",
    stack: ["C++20", "OpenMP", "Python"],
    href: "https://github.com/un4rch",
    capEn: "<strong>MONTE CARLO PRICER 3D</strong> · stochastic cone + terminal density",
    capEs: "<strong>VALORADOR MONTE CARLO 3D</strong> · cono estocástico + densidad final",
    en: ["Monte Carlo option pricer", "Path-dependent payoffs are slow", "C++ with variance reduction", "Speed-up and error"],
    es: ["Valorador Monte Carlo de opciones", "Los payoffs dependientes de trayectoria son lentos", "C++ con reducción de varianza", "Aceleración y error"],
  },
];

let activeProj = 0;
const projW: [number, number, number] = [1, 0, 0];

function updateProjCaption(): void {
  const cap = $<HTMLElement>("#proj-caption");
  const pr = projects[activeProj];
  if (cap) cap.innerHTML = lang === "en" ? pr.capEn : pr.capEs;
}

function renderProjects(): void {
  const list = $<HTMLElement>("#proj-list");
  if (!list) return;
  const [p, m, o] = lang === "en" ? ["PROBLEM", "METHOD", "RESULT"] : ["PROBLEMA", "MÉTODO", "RESULTADO"];
  const viewLbl = lang === "en" ? "Explore code →" : "Ver código →";
  list.innerHTML = projects
    .map((pr, idx) => {
      const t = pr[lang];
      return `<article class="proj-row${idx === activeProj ? " active" : ""}" data-proj="${idx}">
      <button type="button" class="proj-trigger" aria-expanded="${idx === activeProj}">
        <span class="proj-title-wrap">
          <span class="proj-num">${pr.num}</span>
          <span class="proj-name">${t[0]}</span>
        </span>
        <span class="tag-sample">${lang === "en" ? "SAMPLE" : "EJEMPLO"}</span>
      </button>
      <div class="proj-body"><div class="proj-inner"><div class="proj-content">
        <dl class="proj-dl">
          <div><dt>${p}</dt><dd>${t[1]}</dd></div>
          <div><dt>${m}</dt><dd>${t[2]}</dd></div>
          <div><dt>${o}</dt><dd>${t[3]}</dd></div>
        </dl>
        <div class="proj-foot">
          <div class="chips" style="margin-top:0">${pr.stack.map((s) => `<span class="chip sm">${s}</span>`).join("")}</div>
          <a class="proj-link" href="${pr.href}" target="_blank" rel="noopener">${viewLbl}</a>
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
        projW[2] = idx === 2 ? 1 : 0;
        drawManifold(performance.now());
      }
    };
  });
  updateProjCaption();
}

/* =========================================================================
   3. UNIFIED 3D QUANTITATIVE MANIFOLD ENGINE (#stage)
      625 vertices morphing seamlessly E2E from Hero to Contact
      Shapes: stars -> mc -> skills -> proj(0|1|2) -> rec(live|back) -> helix -> orbit
   ========================================================================= */
const series: Record<TabKey, { data: number[]; en: string; es: string }> = {
  live: {
    data: walk(47, 104, 0.0029, 0.0115),
    en: "Funded-challenge account · simulated capital",
    es: "Cuenta de fondeo · capital simulado",
  },
  back: {
    data: walk(19, 260, 0.0024, 0.017),
    en: "Backtest · hypothetical results",
    es: "Backtest · resultados hipotéticos",
  },
};

let tab: TabKey = "live";
let recBackW = 0;
const RET_RANGE = 0.046;
const varInfo: Record<TabKey, { pct: number; u: number }> = {
  live: { pct: -1.8, u: -0.39 },
  back: { pct: -2.4, u: -0.52 },
};

const G = 25;
const N = G * G;
const rM = rng(29);
const SHAPES: ShapeKey[] = [
  "stars",
  "mc",
  "skills",
  "proj0",
  "proj1",
  "proj2",
  "recLive",
  "recBack",
  "helix",
  "orbit",
];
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

const SKILL_PEAKS: [number, number, number, string, string][] = [
  [-0.54, -0.5, 0.72, "Math", "Mates"],
  [0.54, -0.46, 0.8, "Code", "Código"],
  [-0.48, 0.52, 0.56, "Finance", "Finanzas"],
  [0.54, 0.52, 0.66, "ML", "ML"],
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

const mcMean: [number, number, number][] = Array.from({ length: G }, () => [0, 0, 0]);
const sviQuotes: [number, number, number][] = [];
const spreadWave = new Float32Array(G);

{
  let sp = 0;
  for (let c = 0; c < G; c++) {
    if (c) sp = sp * 0.76 + gauss(rM) * 0.48;
    spreadWave[c] = clamp((sp + 2.4) / 4.8) * 2 - 1;
  }

  for (let r = 0; r < G; r++) {
    const v = (r / (G - 1)) * 2 - 1;
    let mcY = 0;
    let p2Y = 0;
    const mcTrend = -0.008 + v * 0.024;
    const p2Trend = -0.014 + v * 0.026;

    for (let c = 0; c < G; c++) {
      const i = r * G + c;
      const u = (c / (G - 1)) * 2 - 1;
      const prog = c / (G - 1);

      vPhase[i] = rM() * Math.PI * 2;
      vTier[i] = rM();
      vDelay[i] = (c / (G - 1) + r / (G - 1)) * 0.5;

      // 0) stars (Hero)
      setP("stars", i, u * 2.15 + (rM() - 0.5) * 0.32, (rM() * 2 - 1) * 1.45, (rM() * 2 - 1) * 0.9);

      // 1) mc (About)
      if (c) mcY += gauss(rM) * 0.092 + mcTrend;
      const my = clamp((mcY + 1.2) / 2.4) * 1.75 - 0.88;
      const mz = v * 0.58 * Math.sqrt(prog);
      setP("mc", i, u * 1.18, my, mz);
      mcMean[c][0] += (u * 1.18) / G;
      mcMean[c][1] += my / G;
      mcMean[c][2] += mz / G;

      // 2) skills (Skill Surface 3D)
      const sz = SKILL_PEAKS.reduce(
        (sum, [a, b, m]) => sum + m * Math.exp(-((u - a) ** 2 + (v - b) ** 2) * 6.2),
        0,
      );
      setP("skills", i, u * 1.05, 0.24 - sz, v * 1.05);

      // 3) proj0 (SVI Volatility Surface 3D)
      const Tmat = (v + 1) * 0.5;
      const iv = 0.14 + (0.48 / (0.55 + Tmat * 1.35)) * (u * u) - 0.11 * u + 0.12 * Tmat;
      const sy = 0.42 - iv * 0.92;
      setP("proj0", i, u * 1.05, sy, v * 1.05);
      if (r % 5 === 2 && c % 4 === 2) {
        sviQuotes.push([u * 1.05, sy + gauss(rM) * 0.055, v * 1.05]);
      }

      // 4) proj1 (Pairs Trading 3D Tunnel)
      let py: number;
      let pz: number;
      if (r < 6) {
        py = -0.56;
        pz = -0.58 + (r / 5) * 1.16;
      } else if (r > 18) {
        py = 0.56;
        pz = -0.58 + ((r - 19) / 5) * 1.16;
      } else {
        const rib = ((r - 6) / 12) * 2 - 1;
        py = -spreadWave[c] * 0.66 + Math.sin(rib * Math.PI * 0.5) * 0.03;
        pz = rib * 0.48;
      }
      setP("proj1", i, u * 1.15, py, pz);

      // 5) proj2 (Monte Carlo Option Pricer 3D + terminal bell wall)
      if (c) p2Y += gauss(rM) * 0.088 + p2Trend;
      if (c >= G - 3) {
        const bell = Math.exp(-(v * v) * 3.8);
        const depth = ((c - (G - 3)) / 2 - 0.5) * 0.24;
        setP("proj2", i, 0.96 + bell * 0.42, v * 0.85, depth);
      } else {
        const pp = c / (G - 4);
        const px = -1.1 + pp * 2.06;
        const ppy = clamp((p2Y + 1.1) / 2.2) * 1.65 - 0.82;
        setP("proj2", i, px, ppy, v * 0.46 * Math.sqrt(pp));
      }

      // 7) helix (Path)
      const theta = v * Math.PI * 1.7 + (c % 2 === 0 ? 0 : Math.PI);
      const radH = 0.14 + Math.abs(u) * 0.09;
      setP("helix", i, Math.cos(theta + u * 0.32) * radH, v * 1.38, Math.sin(theta + u * 0.32) * radH);

      // 8) orbit (Contact)
      const oAng = (c / G) * Math.PI * 2 + v * 0.65;
      const oRad = 1.06 + (r / (G - 1)) * 0.72;
      const oTilt = Math.sin(oAng * 2 + v) * 0.16;
      setP("orbit", i, Math.cos(oAng) * oRad, Math.sin(oAng) * oRad * 0.92, oTilt);
    }
  }

  for (let pass = 0; pass < 3; pass++) {
    for (let c = 1; c < G - 1; c++) {
      mcMean[c][1] = (mcMean[c - 1][1] + mcMean[c][1] * 2 + mcMean[c + 1][1]) * 0.25;
    }
  }

  // 6) Real 3D Rolling Return Distribution Ridgeplots (Gaussian KDE + empirical VaR 95%)
  const kdeGrid: Record<TabKey, Float32Array[]> = { live: [], back: [] };
  let globalMaxD = 0;
  for (const key of ["live", "back"] as TabKey[]) {
    const d = series[key].data;
    const rets = d.slice(1).map((val, idx) => val / d[idx] - 1);
    const sorted = [...rets].sort((a, b) => a - b);
    const varVal = sorted[Math.max(0, Math.floor(sorted.length * 0.05))];
    varInfo[key] = { pct: varVal * 100, u: clamp((varVal / RET_RANGE + 1) * 0.5) * 2 - 1 };

    const winHalf = Math.max(12, Math.floor(rets.length * 0.2));
    const bw = 0.0085;
    const rows: Float32Array[] = [];
    for (let r = 0; r < G; r++) {
      const center = Math.round((r / (G - 1)) * (rets.length - 1));
      const loI = Math.max(0, center - winHalf);
      const hiI = Math.min(rets.length - 1, center + winHalf);
      const count = hiI - loI + 1;
      const row = new Float32Array(G);
      for (let c = 0; c < G; c++) {
        const xRet = ((c / (G - 1)) * 2 - 1) * RET_RANGE;
        let sum = 0;
        for (let k = loI; k <= hiI; k++) {
          const z = (xRet - rets[k]) / bw;
          sum += Math.exp(-0.5 * z * z);
        }
        const dens = sum / (count * bw * Math.sqrt(2 * Math.PI));
        row[c] = dens;
        if (dens > globalMaxD) globalMaxD = dens;
      }
      rows.push(row);
    }
    kdeGrid[key] = rows;
  }
  const pairs: [TabKey, ShapeKey][] = [
    ["live", "recLive"],
    ["back", "recBack"],
  ];
  for (const [key, shapeKey] of pairs) {
    const rows = kdeGrid[key];
    for (let r = 0; r < G; r++) {
      const v = (r / (G - 1)) * 2 - 1;
      for (let c = 0; c < G; c++) {
        const u = (c / (G - 1)) * 2 - 1;
        const normD = rows[r][c] / Math.max(1e-6, globalMaxD);
        setP(shapeKey, r * G + c, u * 1.08, 0.36 - normD * 1.04, v * 1.08);
      }
    }
  }
}

// Scoped interactive 3D drag orbit per showcase
const dragState: Record<DragKey, { yaw: number; pitch: number }> = {
  skills: { yaw: 0, pitch: 0 },
  proj: { yaw: 0, pitch: 0 },
  record: { yaw: 0, pitch: 0 },
};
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
    dragState[key].yaw += (e.clientX - drag.x) * 0.0085;
    dragState[key].pitch = clamp((dragState[key].pitch + (e.clientY - drag.y) * 0.004 + 0.35) / 0.7) * 0.7 - 0.35;
    drag = { key, x: e.clientX, y: e.clientY };
    if (calm) drawManifold(performance.now());
  };
  el.onpointerup = el.onpointercancel = () => {
    drag = null;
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
  const cy = Math.max(h * 0.22, Math.min(h * 0.8, r.top + r.height * 0.46));
  const cx = r.left + r.width * 0.5;
  const sc = Math.min(r.width * 0.36, r.height * 0.44);
  return { cx, cy, sc: Math.max(95, sc) };
}

function chapterState(idx: number, w: number, h: number, time: number): ChapterCam {
  const narrow = w <= 860;
  const tSlow = calm ? 0 : time * 0.00032;

  if (idx === 0) {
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
      sigA: 0,
    };
  }
  if (idx === 1) {
    const s = slotRect(anchors.about, 0.72, 0.5, Math.min(w, h) * 0.24);
    return {
      shape: "mc",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * (narrow ? 0.96 : 1.06),
      yaw: -0.14 + Math.sin(tSlow * 0.8) * 0.04,
      pitch: 0.1,
      wireU: 1.0,
      wireV: 0,
      dotA: 0.24,
      sigA: 1.0,
    };
  }
  if (idx === 2) {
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
      sigA: 0,
    };
  }
  if (idx === 3) {
    const s = slotRect(anchors.projects, 0.72, 0.54, Math.min(w, h) * 0.24);
    const wireV = projW[0] * 1.0 + projW[1] * 0.35 + projW[2] * 0.08;
    const pitch = projW[0] * 0.46 + projW[1] * 0.22 + projW[2] * 0.14;
    const yawBase = projW[0] * 0.46 + projW[1] * -0.16 + projW[2] * -0.14;
    return {
      shape: "proj",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * (narrow ? 0.96 : 1.02),
      yaw: yawBase + Math.sin(tSlow * 0.8) * 0.06 + dragState.proj.yaw,
      pitch: pitch + dragState.proj.pitch,
      wireU: 1.0,
      wireV,
      dotA: 0.22,
      sigA: 0,
    };
  }
  if (idx === 4) {
    const s = slotRect(anchors.record, 0.78, 0.54, Math.min(w, h) * 0.22);
    return {
      shape: "record",
      cx: s.cx,
      cy: s.cy,
      sc: s.sc * (narrow ? 0.96 : 1.08),
      yaw: 0.36 + Math.sin(tSlow * 0.65) * 0.08 + dragState.record.yaw,
      pitch: 0.42 + dragState.record.pitch,
      wireU: 1.0,
      wireV: 0,
      dotA: 0.14,
      sigA: 0,
    };
  }
  if (idx === 5) {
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
      sigA: 0,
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
    sigA: 0,
  };
}

function sampleShape(shapeName: ActiveShape, i: number, out: [number, number, number], time: number): void {
  if (shapeName === "proj") {
    const o = i * 3;
    out[0] = POS.proj0[o] * projW[0] + POS.proj1[o] * projW[1] + POS.proj2[o] * projW[2];
    out[1] = POS.proj0[o + 1] * projW[0] + POS.proj1[o + 1] * projW[1] + POS.proj2[o + 1] * projW[2];
    out[2] = POS.proj0[o + 2] * projW[0] + POS.proj1[o + 2] * projW[1] + POS.proj2[o + 2] * projW[2];
    return;
  }
  if (shapeName === "record") {
    const o = i * 3;
    const wb = recBackW;
    const wl = 1 - wb;
    out[0] = POS.recLive[o] * wl + POS.recBack[o] * wb;
    out[1] = POS.recLive[o + 1] * wl + POS.recBack[o + 1] * wb;
    out[2] = POS.recLive[o + 2] * wl + POS.recBack[o + 2] * wb;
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
const sectionIds = ["#top", "#about", "#skills", "#projects", "#record", "#education", "#contact"];

function getScrollBlend(): { a: number; b: number; t: number } {
  if (calm) smoothY = window.scrollY;
  else {
    const diff = window.scrollY - smoothY;
    smoothY = Math.abs(diff) < 0.4 ? window.scrollY : smoothY + diff * 0.14;
  }
  const tops = sectionIds.map((id) => $<HTMLElement>(id)?.offsetTop ?? 0);
  const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  tops[6] = Math.min(tops[6], maxS);
  if (smoothY <= tops[0]) return { a: 0, b: 0, t: 0 };
  if (smoothY >= tops[6]) return { a: 6, b: 6, t: 0 };
  let idx = 0;
  while (idx < 5 && smoothY >= tops[idx + 1]) idx++;
  const L = Math.max(1, tops[idx + 1] - tops[idx]);
  const hold = L * 0.14;
  const raw = clamp((smoothY - tops[idx] - hold) / Math.max(1, L - 2 * hold));
  return { a: idx, b: idx + 1, t: raw };
}

const SX = new Float32Array(N);
const SY = new Float32Array(N);
const SZ = new Float32Array(N);
const SELEV = new Float32Array(N);
const tmpA: [number, number, number] = [0, 0, 0];
const tmpB: [number, number, number] = [0, 0, 0];
const ACC = "127,200,255";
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

  for (let k = 0; k < 3; k++) projW[k] += ((k === activeProj ? 1 : 0) - projW[k]) * (calm ? 1 : 0.11);
  recBackW += ((tab === "back" ? 1 : 0) - recBackW) * (calm ? 1 : 0.11);
  for (let k = 0; k < 4; k++) peakBoost[k] += ((k === activePeak ? 1.28 : 1.0) - peakBoost[k]) * (calm ? 1 : 0.14);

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
  const wireU = lerp(stA.wireU, stB.wireU, te);
  const wireV = lerp(stA.wireV, stB.wireV, te);
  const dotA = lerp(stA.dotA, stB.dotA, te);
  const sigA = lerp(stA.sigA, stB.sigA, te);

  const wHero = (a === 0 ? 1 - te : 0) + (b === 0 ? te : 0);
  const wSkills = (a === 2 ? 1 - te : 0) + (b === 2 ? te : 0);
  const wProj = (a === 3 ? 1 - te : 0) + (b === 3 ? te : 0);
  const wRec = (a === 4 ? 1 - te : 0) + (b === 4 ? te : 0);
  const wOrbit = (a === 6 ? 1 - te : 0) + (b === 6 ? te : 0);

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
  const activeVarU = lerp(varInfo.live.u, varInfo.back.u, recBackW);
  if (cleanWireU > 0.015) {
    for (let r = 0; r < G; r++) {
      const isBandPlane = wProj > 0.5 && projW[1] > 0.5 && (r < 6 || r > 18);
      for (let c = 0; c < G - 1; c++) {
        const i0 = r * G + c;
        const i1 = i0 + 1;
        const zm = (SELEV[i0] + SELEV[i1]) * 0.5;
        const uMid = ((c + 0.5) / (G - 1)) * 2 - 1;
        const isVarTail = wRec > 0.55 && uMid <= activeVarU;
        const al = (isBandPlane ? 0.14 : isVarTail ? 0.28 + 0.5 * zm : 0.11 + 0.44 * zm) * cleanWireU;
        x.beginPath();
        x.moveTo(SX[i0], SY[i0]);
        x.lineTo(SX[i1], SY[i1]);
        x.strokeStyle =
          isBandPlane || isVarTail
            ? `rgba(242,198,99,${al})`
            : `rgba(${Math.round(100 + 100 * zm)},${Math.round(172 + 68 * zm)},255,${al})`;
        x.lineWidth = isBandPlane ? 0.75 : isVarTail ? 0.95 + 0.55 * zm : 0.7 + 0.68 * zm;
        x.stroke();
      }
    }
  }

  // 4b) Track Record 3D Ridgeplot 0% & VaR 95% floor guides
  const dRec = smoothstep(0.64, 0.96, wRec);
  if (dRec > 0.02) {
    const [z0x, z0y] = project3D(0, 0.36, -1.12, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    const [z1x, z1y] = project3D(0, 0.36, 1.12, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    x.strokeStyle = `rgba(255,255,255,${0.22 * dRec})`;
    x.lineWidth = 1;
    x.setLineDash([4, 5]);
    x.beginPath();
    x.moveTo(z0x, z0y);
    x.lineTo(z1x, z1y);
    x.stroke();

    const vx = activeVarU * 1.08;
    const [v0x, v0y] = project3D(vx, 0.36, -1.12, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    const [v1x, v1y] = project3D(vx, 0.36, 1.12, cx, cy, sc, cyaw, syaw, cpitch, spitch);
    x.strokeStyle = `rgba(242,198,99,${0.48 * dRec})`;
    x.beginPath();
    x.moveTo(v0x, v0y);
    x.lineTo(v1x, v1y);
    x.stroke();
    x.setLineDash([]);

    x.font = '500 10.5px "JetBrains Mono", Consolas, monospace';
    x.textAlign = "center";
    const frontZ = z0y >= z1y ? [z0x, z0y] : [z1x, z1y];
    const frontV = v0y >= v1y ? [v0x, v0y] : [v1x, v1y];
    x.fillStyle = `rgba(255,255,255,${0.62 * dRec})`;
    x.fillText("0%", frontZ[0], frontZ[1] + 15);
    x.fillStyle = `rgba(242,198,99,${0.9 * dRec})`;
    x.fillText("VaR 95%", frontV[0], frontV[1] + 15);
  }

  // 5) Transverse wires
  const cleanWireV = wireV * smoothstep(0.55, 0.95, 1 - wHero);
  const splitSpreadBands = wProj > 0.45 && projW[1] > 0.45;
  if (cleanWireV > 0.015) {
    for (let c = 0; c < G; c++) {
      for (let r = 0; r < G - 1; r++) {
        if (splitSpreadBands && (r === 5 || r === 18)) continue;
        const i0 = r * G + c;
        const i1 = i0 + G;
        const zm = (SELEV[i0] + SELEV[i1]) * 0.5;
        const isBand = splitSpreadBands && (r < 5 || r > 18);
        const al = (isBand ? 0.13 : 0.1 + 0.44 * zm) * cleanWireV;
        x.beginPath();
        x.moveTo(SX[i0], SY[i0]);
        x.lineTo(SX[i1], SY[i1]);
        x.strokeStyle = isBand
          ? `rgba(242,198,99,${al})`
          : `rgba(${Math.round(100 + 100 * zm)},${Math.round(172 + 68 * zm)},255,${al})`;
        x.lineWidth = isBand ? 0.7 : 0.7 + 0.6 * zm;
        x.stroke();
      }
    }
  }

  // 6) About 3D Monte Carlo extracted signal curve
  const cleanSig = sigA * smoothstep(0.65, 0.96, 1 - wHero);
  if (cleanSig > 0.02) {
    x.beginPath();
    for (let c = 0; c < G; c++) {
      const [mx, my] = project3D(mcMean[c][0], mcMean[c][1], mcMean[c][2], cx, cy, sc, cyaw, syaw, cpitch, spitch);
      if (c === 0) x.moveTo(mx, my);
      else x.lineTo(mx, my);
    }
    x.strokeStyle = `rgba(${ACC},${0.2 * cleanSig})`;
    x.lineWidth = 7;
    x.stroke();
    x.strokeStyle = `rgba(210,238,255,${0.86 * cleanSig})`;
    x.lineWidth = 1.8;
    x.stroke();
  }

  // 7) Projects 01 SVI scatter quotes
  const dSvi = smoothstep(0.6, 0.95, wProj) * projW[0];
  if (dSvi > 0.02) {
    x.fillStyle = `rgba(255,255,255,${0.72 * dSvi})`;
    for (const [qx, qy, qz] of sviQuotes) {
      const [px, py] = project3D(qx, qy, qz, cx, cy, sc, cyaw, syaw, cpitch, spitch);
      x.beginPath();
      x.arc(px, py, 2.2, 0, Math.PI * 2);
      x.fill();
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

function updateRecordMetrics(): void {
  const { data } = series[tab];
  const ret = data.slice(1).map((v, i) => v / data[i] - 1);
  const mean = ret.reduce((a, b) => a + b, 0) / ret.length;
  const sd = Math.sqrt(ret.reduce((a, b) => a + (b - mean) ** 2, 0) / (ret.length - 1));
  let top = data[0];
  let dd = 0;
  for (const v of data) {
    top = Math.max(top, v);
    dd = Math.min(dd, v / top - 1);
  }
  const totalRet = (data[data.length - 1] / data[0] - 1) * 100;
  const mRet = $<HTMLElement>("#m-ret");
  const mDd = $<HTMLElement>("#m-dd");
  const mSh = $<HTMLElement>("#m-sh");
  const mVol = $<HTMLElement>("#m-vol");
  const kindEl = $<HTMLElement>("#kind");
  const recCap = $<HTMLElement>("#rec-caption");

  if (mRet) mRet.textContent = `${totalRet >= 0 ? "+" : ""}${totalRet.toFixed(1)}%`;
  if (mDd) mDd.textContent = `${(dd * 100).toFixed(1)}%`;
  if (mSh) mSh.textContent = ((mean / sd) * Math.sqrt(52)).toFixed(2);
  if (mVol) mVol.textContent = `${(sd * Math.sqrt(52) * 100).toFixed(1)}%`;
  if (kindEl) kindEl.textContent = series[tab][lang];
  eqCanvas?.setAttribute(
    "aria-label",
    lang === "en" ? "Equity curve (sample data)" : "Curva de capital (datos de ejemplo)",
  );
  const varStr = `${varInfo[tab].pct.toFixed(1)}%`;
  if (recCap) {
    recCap.innerHTML =
      lang === "en"
        ? `<strong>RETURN DENSITY 3D</strong> · rolling KDE · VaR 95% <span style="color:var(--gold)">${varStr}</span>`
        : `<strong>DENSIDAD DE RETORNOS 3D</strong> · KDE móvil · VaR 95% <span style="color:var(--gold)">${varStr}</span>`;
  }
}

function drawEquity(time: number): void {
  if (!eqCanvas || (!equityInView && !calm)) return;
  const [x, w, h] = fit(eqCanvas);
  if (!x) return;
  const { data } = series[tab];
  const pct = data.map((v) => (v / data[0] - 1) * 100);
  const lo = Math.min(0, Math.min(...pct)) - 2;
  const hi = Math.max(...pct) + 3;

  const padL = 48;
  const padR = 14;
  const padT = 12;
  const padB = 26;
  const pw = w - padL - padR;
  const ph = h - padT - padB;
  const toX = (i: number) => padL + (i / (pct.length - 1)) * pw;
  const toY = (v: number) => padT + (1 - (v - lo) / (hi - lo || 1)) * ph;

  const prog = calm ? 1 : equityT0 < 0 ? 0 : easeOutCubic(clamp((time - equityT0) / 1050));

  x.font = '11px "JetBrains Mono", Consolas, monospace';
  x.textAlign = "right";
  x.textBaseline = "middle";
  for (let i = 0; i <= 4; i++) {
    const val = lo + ((hi - lo) * i) / 4;
    const yy = toY(val);
    x.strokeStyle = "rgba(255,255,255,0.06)";
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(padL, yy);
    x.lineTo(w - padR, yy);
    x.stroke();
    x.fillStyle = "rgba(255,255,255,0.44)";
    x.fillText(`${val >= 0 ? "+" : ""}${Math.round(val)}%`, padL - 8, yy);
  }

  const y0 = toY(0);
  x.strokeStyle = "rgba(255,255,255,0.18)";
  x.setLineDash([4, 5]);
  x.beginPath();
  x.moveTo(padL, y0);
  x.lineTo(w - padR, y0);
  x.stroke();
  x.setLineDash([]);

  x.textAlign = "center";
  x.textBaseline = "top";
  x.fillStyle = "rgba(255,255,255,0.42)";
  [0, Math.floor((pct.length - 1) / 2), pct.length - 1].forEach((idx) => {
    x.fillText(`${lang === "en" ? "W" : "S"}${idx + 1}`, toX(idx), h - padB + 8);
  });

  if (prog > 0) {
    const n = Math.max(2, Math.round((pct.length - 1) * prog) + 1);
    const grad = x.createLinearGradient(0, padT, 0, padT + ph);
    grad.addColorStop(0, "rgba(127,200,255,0.22)");
    grad.addColorStop(1, "rgba(127,200,255,0.0)");
    x.beginPath();
    x.moveTo(toX(0), padT + ph);
    for (let i = 0; i < n; i++) x.lineTo(toX(i), toY(pct[i]));
    x.lineTo(toX(n - 1), padT + ph);
    x.closePath();
    x.fillStyle = grad;
    x.fill();

    x.beginPath();
    for (let i = 0; i < n; i++) {
      if (i === 0) x.moveTo(toX(i), toY(pct[i]));
      else x.lineTo(toX(i), toY(pct[i]));
    }
    x.strokeStyle = "#7fc8ff";
    x.lineWidth = 2;
    x.stroke();

    x.beginPath();
    x.arc(toX(n - 1), toY(pct[n - 1]), 3.5, 0, Math.PI * 2);
    x.fillStyle = "#fff";
    x.fill();

    if (eqHoverIdx >= 0 && eqHoverIdx < n) {
      const hx = toX(eqHoverIdx);
      const hy = toY(pct[eqHoverIdx]);
      x.strokeStyle = "rgba(255,255,255,0.28)";
      x.setLineDash([3, 4]);
      x.beginPath();
      x.moveTo(hx, padT);
      x.lineTo(hx, padT + ph);
      x.stroke();
      x.setLineDash([]);
      x.beginPath();
      x.arc(hx, hy, 5, 0, Math.PI * 2);
      x.fillStyle = "#7fc8ff";
      x.fill();
      x.strokeStyle = "#fff";
      x.lineWidth = 1.6;
      x.stroke();
    }
  }
}

if (eqCanvas && eqTip) {
  eqCanvas.onpointermove = (e) => {
    const r = eqCanvas.getBoundingClientRect();
    const padL = 48;
    const padR = 14;
    const pw = r.width - padL - padR;
    const rel = clamp((e.clientX - r.left - padL) / Math.max(1, pw));
    const { data } = series[tab];
    const idx = Math.round(rel * (data.length - 1));
    eqHoverIdx = idx;
    const ret = (data[idx] / data[0] - 1) * 100;
    eqTip.innerHTML = `<span>${lang === "en" ? "Week " : "Semana "}${idx + 1}</span>${ret >= 0 ? "+" : ""}${ret.toFixed(2)}%`;
    eqTip.style.left = `${Math.min(r.width - 125, Math.max(padL, e.clientX - r.left + 12))}px`;
    eqTip.classList.add("show");
    if (calm) drawEquity(performance.now());
  };
  eqCanvas.onpointerleave = () => {
    eqHoverIdx = -1;
    eqTip.classList.remove("show");
    if (calm) drawEquity(performance.now());
  };
}

$$<HTMLButtonElement>("[data-tab]").forEach((b) => {
  b.onclick = () => {
    const nextTab = (b.dataset.tab as TabKey) ?? "live";
    tab = nextTab;
    equityT0 = performance.now();
    eqHoverIdx = -1;
    eqTip?.classList.remove("show");
    $$<HTMLButtonElement>("[data-tab]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    updateRecordMetrics();
    if (calm) {
      recBackW = tab === "back" ? 1 : 0;
      drawManifold(performance.now());
      drawEquity(performance.now());
    }
  };
});

/* =========================================================================
   5. CV BUTTON, ROLE ROTATOR, I18N & REVEAL / TIMELINES
   ========================================================================= */
$$<HTMLAnchorElement>(".cv").forEach((a) => {
  a.innerHTML = `<span class="dl"><svg class="arrow" viewBox="0 0 16 16"><path d="M8 1v9M4.5 6.5 8 10l3.5-3.5"/></svg><svg class="tray" viewBox="0 0 16 16"><path d="M2 11v3h12v-3"/></svg><svg class="check" viewBox="0 0 16 16"><path d="M3 8.5 6.5 12 13 4.5"/></svg></span>
    <span class="lbl"><span class="stack"><span data-es="Descargar CV">Download CV</span><span data-es="Obtener PDF · ES">Get the PDF · EN</span><span data-es="CV próximamente">CV coming soon</span></span></span>`;
  a.onclick = (e) => {
    e.preventDefault();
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
      e.target.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        const t0 = performance.now();
        const end = Number(el.dataset.count ?? 0);
        const step = (now: number) => {
          const t = calm ? 1 : clamp((now - t0) / 1100);
          const val = Math.round(end * easeOutCubic(t));
          el.textContent = val < 10 ? `0${val}` : String(val);
          if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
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
