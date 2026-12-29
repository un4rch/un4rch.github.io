import { cvPath, type Lang } from "../data/profile";
import type { TrackRecord } from "../lib/ftmo";
import { createPickList } from "./pick-list";
import { createSimulator } from "./simulator";
import { createJourney, type AccountChart, type Journey } from "./stage/journey";

const $ = <T extends Element = HTMLElement>(s: string): T | null => document.querySelector<T>(s);
const $$ = <T extends Element = HTMLElement>(s: string): T[] => [...document.querySelectorAll<T>(s)];

const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
let lang: Lang = "en";

const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const easeOutCubic = (t: number): number => 1 - (1 - t) ** 3;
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

const onScrollChrome = (): void => {
  document.body.classList.toggle("scrolled", window.scrollY > 28);
  const maxS = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  if (railProg) railProg.style.transform = `scaleY(${clamp(window.scrollY / maxS)})`;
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

/** Follows the scroll with the same feel at any frame rate. */
let smoothY = window.scrollY;
function followScroll(dt: number): void {
  const diff = window.scrollY - smoothY;
  smoothY = calm || Math.abs(diff) < 0.4 ? window.scrollY : smoothY + diff * (1 - Math.exp(-dt * 9));
}

/* =========================================================================
   2. TRACK RECORD (#equity) & SIMULATOR
   ========================================================================= */
const recordData = JSON.parse($("#ftmo-data")?.textContent ?? "null") as TrackRecord | null;
const FAIL = "248,122,122";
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
}

/** Vertical scale of the chart: both limits always fit in it. */
const EQ_LO = Math.min(recordData?.maxLossPct ?? 0, ...eqPct) - 2;
const EQ_HI = Math.max(recordData?.targetPct ?? 0, ...eqPct) + 2.5;
const eqY = (pct: number, height: number): number =>
  EQ_PAD.t + (1 - (pct - EQ_LO) / (EQ_HI - EQ_LO)) * (height - EQ_PAD.t - EQ_PAD.b);

/** The same chart, for the particles that draw it behind. */
function accountChart(): AccountChart | null {
  if (!recordData || !eqCanvas) return null;
  const { targetPct, maxLossPct } = recordData;
  const top = targetPct ?? -maxLossPct;
  const share = (pct: number): number => (pct - maxLossPct) / (top - maxLossPct);
  return {
    box: () => {
      const r = eqCanvas.getBoundingClientRect();
      return {
        left: r.left + EQ_PAD.l,
        right: r.right - EQ_PAD.r,
        target: r.top + eqY(top, r.height),
        loss: r.top + eqY(maxLossPct, r.height),
      };
    },
    curve: eqPct.map(share),
    start: share(0),
    hasTarget: targetPct !== null,
  };
}

function drawEquity(time: number): void {
  if (!recordData || !eqCanvas || (!equityInView && !calm)) return;
  const [x, w, h] = fit(eqCanvas);
  if (!x) return;
  const { targetPct, maxLossPct } = recordData;
  const n = eqPct.length;

  const pw = w - EQ_PAD.l - EQ_PAD.r;
  const ph = h - EQ_PAD.t - EQ_PAD.b;
  const floorY = EQ_PAD.t + ph;
  const toX = (i: number) => EQ_PAD.l + (n > 1 ? i / (n - 1) : 0) * pw;
  const toY = (v: number) => eqY(v, h);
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
  const step = EQ_HI - EQ_LO > 40 ? 10 : 5;
  for (let v = Math.ceil(EQ_LO / step) * step; v <= EQ_HI; v += step) {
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
   3. CV BUTTON, ROLE ROTATOR, I18N & REVEAL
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
    updateRecordMetrics();
    simulator.render(lang);
    if (calm) {
      journey?.frame(0, 0, smoothY);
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

updateRecordMetrics();

const simulator = createSimulator(
  { targetPct: recordData?.targetPct ?? 10, maxLossPct: recordData?.maxLossPct ?? -10 },
  (table) => {
    journey?.setPaths(table);
    if (calm) journey?.frame(0, 0, window.scrollY);
  },
);
simulator.render(lang);
$<HTMLDetailsElement>("#sim")?.addEventListener("toggle", (e) => {
  const sim = e.currentTarget as HTMLDetailsElement;
  if (sim.open) sim.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
});
const projects = createPickList("#projects", ".proj-row", ".proj-trigger");
const skills = createPickList("#skills", ".skill-row", ".skill-trigger");

/* =========================================================================
   4. PARTICLE STAGE, JUMPS BETWEEN SECTIONS & MAIN LOOP
   ========================================================================= */
let journey: Journey | null = null;

async function startJourney(): Promise<void> {
  const canvas = $<HTMLCanvasElement>("#journey");
  const photo = $<HTMLImageElement>(".portrait");
  try {
    if (!canvas || !photo) return;
    await photo.decode();
    journey = createJourney({ canvas, photo, calm, paths: simulator.table, projects, skills, chart: accountChart() });
  } catch (error) {
    console.warn("[stage]", error);
  } finally {
    document.documentElement.classList.remove("gl-wait");
  }
}

/** A long jump goes straight to its section, without running every form in between. */
if (!calm) {
  document.addEventListener("click", (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
    const target = link && $<HTMLElement>(link.getAttribute("href") ?? "");
    if (!link || !target || link.classList.contains("skip") || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const top = target.offsetTop - parseFloat(getComputedStyle(target).scrollMarginTop);
    const project = link.dataset.project;
    const y = Math.min(top, document.documentElement.scrollHeight - window.innerHeight);
    if (Math.abs(y - window.scrollY) < window.innerHeight * 1.3) return;
    e.preventDefault();
    document.body.classList.add("jumping");
    window.setTimeout(() => {
      window.scrollTo({ top: y, behavior: "instant" });
      smoothY = window.scrollY;
      history.pushState(null, "", link.hash);
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      document.body.classList.remove("jumping");
      if (project) projects.onPick(Number(project));
    }, 260);
  });
}

void startJourney().then(() => {
  if (calm) journey?.frame(0, 0, window.scrollY);
});

if (calm) {
  $$<HTMLElement>("[data-project]").forEach((el) => {
    el.addEventListener("click", () => projects.onPick(Number(el.dataset.project)));
  });
  equityInView = true;
  followScroll(0);
  drawEquity(performance.now());
  window.addEventListener(
    "scroll",
    () => {
      followScroll(0);
      journey?.frame(0, 0, smoothY);
    },
    { passive: true },
  );
  window.addEventListener("resize", () => {
    journey?.frame(0, 0, smoothY);
    drawEquity(performance.now());
  });
} else {
  let last = performance.now();
  const loop = (time: number) => {
    const dt = Math.min(0.1, Math.max(0, time - last) / 1000);
    last = time;
    followScroll(dt);
    journey?.frame(time, dt, smoothY);
    drawEquity(time);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
