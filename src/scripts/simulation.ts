// Monte Carlo of a strategy under the two limits of the account: it runs until it reaches the
// profit target or the maximum loss. The parameters are always the visitor's, never real results.
type Vec = [number, number, number];

export interface Strategy {
  /** 0–1 */
  winRate: number;
  /** Average win, in units of what is risked. */
  reward: number;
  /** Risk per trade, in % of the initial balance. */
  risk: number;
}

export interface Limits {
  targetPct: number;
  maxLossPct: number;
}

export interface SimulationResult {
  /** Share of runs that end at the target, 0–1. */
  reach: number;
  runs: number;
  medianTrades: number;
  /** Average result per trade, in units of risk. */
  expectancy: number;
  /** PATHS rows of STEPS points: x, y, z and 1 if the path fails. */
  table: Float32Array;
}

/** A coin toss: no edge until the visitor adds one. */
export const START: Strategy = { winRate: 0.5, reward: 1, risk: 1 };
export const PATHS = 42;
export const STEPS = 48;
const RUNS = 2000;

export function mulberry(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Height of a balance change in the drawing. */
export const fanY = (pct: number, { targetPct, maxLossPct }: Limits): number =>
  (((targetPct + maxLossPct) / 2 - pct) / (targetPct - maxLossPct)) * 1.5;

export function simulate({ winRate, reward, risk }: Strategy, limits: Limits): SimulationResult {
  const { targetPct, maxLossPct } = limits;
  const win = risk * reward;
  let reached = 0;
  const lengths: number[] = [];
  const drawn: number[][] = [];

  // The same luck in every simulation, so the paths bend when a parameter changes instead of jumping.
  // Runs come in mirrored pairs: with no edge, the result is exactly half and half.
  for (let run = 0; run < RUNS; run++) {
    const random = mulberry(1000 + (run >> 1));
    const mirror = run % 2 === 1;
    const path = run < PATHS ? [0] : null;
    let pct = 0;
    let trades = 0;
    while (pct < targetPct - 1e-9 && pct > maxLossPct + 1e-9) {
      const u = random();
      pct += (mirror ? 1 - u : u) < winRate ? win : -risk;
      pct = Math.max(maxLossPct, Math.min(targetPct, pct));
      trades++;
      path?.push(pct);
    }
    if (pct >= targetPct - 1e-9) reached++;
    lengths.push(trades);
    if (path) drawn.push(path);
  }

  const longest = Math.max(...drawn.map((path) => path.length - 1));
  const table = new Float32Array(PATHS * STEPS * 4);
  drawn.forEach((path, row) => {
    const last = STEPS - 1;
    const failed = path[path.length - 1] <= maxLossPct + 1e-9 ? 1 : 0;
    // The start and the outcome are exact; the noise trade by trade is smoothed
    let line = Array.from({ length: STEPS }, (_, col) => path[Math.round((col / last) * (path.length - 1))]);
    for (let pass = 0; pass < 3; pass++) {
      line = line.map((v, i) => (i === 0 || i === last ? v : (line[i - 1] + 2 * v + line[i + 1]) / 4));
    }
    // Neighbouring rows are mirrored runs: spread them in depth
    const depth = (((row * 17) % PATHS) / (PATHS - 1)) * 2 - 1;
    line.forEach((pct, col) => {
      const time = ((col / last) * (path.length - 1)) / longest;
      const fan = Math.min(1, time * 3);
      // Early trades get more room, since most runs are decided soon
      const at: Vec = [time ** 0.6 * 2.3 - 1.15, fanY(pct, limits), depth * 0.6 * fan * (2 - fan)];
      table.set([...at, failed], (row * STEPS + col) * 4);
    });
  });

  lengths.sort((a, b) => a - b);
  return {
    reach: reached / RUNS,
    runs: RUNS,
    medianTrades: lengths[RUNS >> 1],
    expectancy: winRate * reward - (1 - winRate),
    table,
  };
}
