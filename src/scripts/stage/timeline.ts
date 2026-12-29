// Path: places the bars of the career for the particles, and the line that sweeps the axis. The scroll
// moves that line from the first year to today; afterwards it follows the pointer and lights whatever
// was going on at that moment.

/** Same as in shaders.ts. */
export const BARS = 16;
const KINDS = ["done", "year", "soon", "now"];
const TONES: Record<string, number> = { tech: 0, both: 0.5, markets: 1 };
/** Part of the particles that draws bars; the rest are in the line. */
const IN_BARS = 0.9;

export interface Timeline {
  /** x where it starts and ends so far, y and whole length. */
  bar: Float32Array;
  /** Tone, light, kind and share of the particles up to this bar. */
  look: Float32Array;
  /** Line: x, top, bottom and light. */
  line: [number, number, number, number];
  /** Radius of the bars. */
  thick: number;
  measure: () => void;
  /** `sweep`: 0–1 from the first year to today; null when each bar grows as it comes into view. */
  update: (sweep: number | null, dt: number) => void;
}

const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number): number => t * t * (3 - 2 * t);

/** `changed` runs after each action of the visitor, for pages that only draw on demand. */
export function createTimeline(section: HTMLElement, calm: boolean, changed: () => void): Timeline {
  const table = section.querySelector<HTMLElement>(".path-table")!;
  const chart = section.querySelector<HTMLElement>(".path-chart")!;
  const mark = section.querySelector<HTMLElement>(".path-now")!;
  const label = mark.querySelector("b")!;
  const band = section.querySelector<HTMLElement>(".path-band")!;
  const length = band.querySelector("b")!;
  const start = Number(table.dataset.start);
  const years = Number(table.dataset.end) - start;
  const now = Number(table.dataset.now);

  const rows = [...section.querySelectorAll<HTMLElement>(".path-row")].slice(0, BARS).map((el) => ({
    el,
    track: el.querySelector<HTMLElement>(".path-bar")!,
    from: Number(el.dataset.from),
    to: Number(el.dataset.to),
    kind: Math.max(0, KINDS.indexOf(el.dataset.kind ?? "")),
    tone: TONES[el.dataset.tone ?? ""] ?? 0,
    months: Number(el.dataset.months ?? 0),
    /** Place in the section, in pixels. */
    x: 0,
    y: 0,
    width: 0,
    grown: Number(calm),
    light: 1,
  }));
  let area = { left: 0, width: 0, top: 0, bottom: 0 };
  /** The chart is one table; on phones each stage carries its own bar. */
  let wide = true;

  let probe: number | null = null;
  let hovered: (typeof rows)[number] | null = null;
  let front = calm ? now : 0;

  const spanish = (): boolean => document.documentElement.lang === "es";
  const month = (share: number): string => {
    const at = start + share * years;
    const date = new Date(Math.floor(at), Math.floor((at % 1) * 12 + 0.02), 1);
    return date.toLocaleDateString(spanish() ? "es-ES" : "en-GB", { month: "short", year: "numeric" });
  };
  const duration = (months: number): string => {
    const [y, m] = [Math.floor(months / 12), months % 12];
    const part = (n: number, one: string, many: string): string => (n ? `${n} ${n === 1 ? one : many}` : "");
    const [ys, ms] = spanish()
      ? [part(y, "año", "años"), part(m, "mes", "meses")]
      : [part(y, "year", "years"), part(m, "month", "months")];
    return [ys, ms].filter(Boolean).join(spanish() ? " y " : " and ");
  };

  table.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const box = chart.getBoundingClientRect();
    const share = (e.clientX - box.left) / box.width;
    probe = wide && share >= -0.01 ? Math.max(0, Math.min(now, share)) : null;
    const el = (e.target as Element).closest(".path-row");
    hovered = probe === null ? (rows.find((row) => row.el === el) ?? null) : null;
    changed();
  });
  table.addEventListener("pointerleave", () => {
    probe = hovered = null;
    changed();
  });

  const bar = new Float32Array(BARS * 4);
  const look = new Float32Array(BARS * 4).fill(1);
  const timeline: Timeline = {
    bar,
    look,
    line: [0, 0, 0, 0],
    thick: 9,

    measure() {
      const home = section.getBoundingClientRect();
      const pin = section.firstElementChild!.getBoundingClientRect();
      const box = chart.getBoundingClientRect();
      wide = box.width > 0;
      timeline.thick = wide ? 9 : 7;
      area = { left: box.left - home.left, width: box.width, top: box.top - pin.top, bottom: box.bottom - pin.top };
      for (const row of rows) {
        const r = row.track.getBoundingClientRect();
        Object.assign(row, { x: r.left - home.left, y: r.top - pin.top + r.height / 2, width: r.width });
      }
      const weights = rows.map((row) => (row.kind === 1 || row.kind === 2 ? 26 : Math.min(44, row.width * 1.2) + row.width));
      const total = weights.reduce((a, b) => a + b, 0);
      let sum = 0;
      weights.forEach((weight, i) => {
        sum += weight;
        look[i * 4 + 3] = (sum / total) * IN_BARS;
      });
      for (let i = rows.length; i < BARS; i++) look[i * 4 + 3] = IN_BARS;
    },

    update(sweep, dt) {
      const pin = section.firstElementChild!.getBoundingClientRect();
      const h = window.innerHeight;
      const reached = sweep === null ? now : now * sweep;
      const k = calm ? 1 : 1 - Math.exp(-dt * 9);
      const target = sweep !== null && sweep < 1 ? reached : (probe ?? now);
      front += (target - front) * (sweep !== null && sweep < 1 ? (calm ? 1 : 1 - Math.exp(-dt * 24)) : k);

      rows.forEach((row, i) => {
        const y = pin.top + row.y;
        const seen = sweep === null ? y < h * 0.9 : row.kind === 2 ? sweep >= 1 : false;
        if (seen) row.grown = clamp(row.grown + (calm ? 1 : dt / 0.9));
        const share =
          sweep === null || row.kind === 2 ? ease(row.grown) : clamp((reached - row.from) / Math.max(1e-4, row.to - row.from));
        row.el.classList.toggle("on", share > 0);
        const busy = probe !== null ? row.from <= probe + 1e-3 && probe <= row.to : hovered ? hovered === row : true;
        row.light += ((busy ? 1 : 0.26) - row.light) * k;
        row.el.classList.toggle("off", !busy);
        bar.set([pin.left + row.x, pin.left + row.x + row.width * share, y, row.width], i * 4);
        look.set([row.tone, row.light, row.kind], i * 4);
      });

      const waiting = rows.filter((row) => reached < row.from).length / rows.length;
      const strength = !wide ? 0 : (0.32 / (1 + 6 * waiting)) * (probe === null ? 1 : 1.5);
      timeline.line = [area.left + pin.left + front * area.width, area.top + pin.top + 22, area.bottom + pin.top, strength];

      mark.style.left = `${(front * 100).toFixed(3)}%`;
      const resting = Math.abs(front - now) < 0.004;
      const text = resting ? (spanish() ? "Hoy" : "Today") : month(front);
      if (label.textContent !== text) label.textContent = text;
      band.classList.toggle("show", !!hovered?.months && hovered.el.classList.contains("on"));
      if (hovered?.months) {
        band.style.left = `${hovered.from * 100}%`;
        band.style.width = `${(hovered.to - hovered.from) * 100}%`;
        length.textContent = duration(hovered.months);
      }
    },
  };
  return timeline;
}
