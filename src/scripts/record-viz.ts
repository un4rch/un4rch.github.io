// Track-record 3D shape: a Monte Carlo of the FTMO challenge. Each line is one simulated account
// that ends where it is decided: at the profit target (passed) or at the maximum loss (failed).
import type { L10n } from "../data/profile";

type Vec = [number, number, number];

interface Limits {
  targetPct: number;
  maxLossPct: number;
}

export interface ChallengeSim {
  point: (row: number, col: number) => Vec;
  failed: boolean[];
  labels: { at: Vec; text: L10n; failed?: boolean; align: CanvasTextAlign; below?: boolean }[];
  /** Planes of the two limits. */
  limits: { corners: Vec[]; failed?: boolean }[];
  caption: L10n;
}

const WIN_RATE = 0.45;
const REWARD = 1.5;
/** Risk per trade, in % of the initial balance. */
const RISK = 1;

export function simulateChallenge({ targetPct, maxLossPct }: Limits, size: number, random: () => number): ChallengeSim {
  const last = size - 1;
  const accounts = Array.from({ length: size }, () => {
    const path = [0];
    let pct = 0;
    while (pct < targetPct && pct > maxLossPct) {
      pct += random() < WIN_RATE ? RISK * REWARD : -RISK;
      pct = Math.max(maxLossPct, Math.min(targetPct, pct));
      path.push(pct);
    }
    return path;
  });
  const isFailed = (path: number[]): boolean => path[path.length - 1] <= maxLossPct;
  // Depth has a meaning: passed accounts from fastest to slowest, failed ones in front
  accounts.sort((a, b) => Number(isFailed(a)) - Number(isFailed(b)) || a.length - b.length);
  const longest = Math.max(...accounts.map((path) => path.length - 1));
  const failed = accounts.map(isFailed);
  const lost = failed.filter(Boolean).length;
  const passed = size - lost;

  // Drawn paths keep the start and the outcome and smooth out the trade-by-trade noise
  const drawn = accounts.map((path) => {
    let line = Array.from({ length: size }, (_, col) => path[Math.round((col / last) * (path.length - 1))]);
    for (let pass = 0; pass < 4; pass++) {
      line = line.map((v, i) => (i === 0 || i === last ? v : (line[i - 1] + 2 * v + line[i + 1]) / 4));
    }
    return line;
  });

  const mid = (targetPct + maxLossPct) / 2;
  const y = (pct: number): number => ((mid - pct) / (targetPct - maxLossPct)) * 1.5;
  const plane = (pct: number): Vec[] => [
    [-1.15, y(pct), -0.6],
    [1.15, y(pct), -0.6],
    [1.15, y(pct), 0.6],
    [-1.15, y(pct), 0.6],
  ];
  return {
    point: (row, col) => {
      const time = ((col / last) * (accounts[row].length - 1)) / longest;
      const fan = Math.min(1, time * 3);
      // Early trades get more room, since most accounts are decided soon
      return [time ** 0.7 * 2.3 - 1.15, y(drawn[row][col]), (1 - (row / last) * 2) * 0.6 * fan * (2 - fan)];
    },
    failed,
    labels: [
      {
        at: [-1.15, y(targetPct), 0.6],
        align: "left",
        text: { en: `${passed} passed · +${targetPct}%`, es: `${passed} aprobadas · +${targetPct}%` },
      },
      {
        at: [-1.15, y(maxLossPct), -0.6],
        align: "left",
        below: true,
        failed: true,
        text: { en: `${lost} failed · −${-maxLossPct}%`, es: `${lost} suspendidas · −${-maxLossPct}%` },
      },
    ],
    limits: [{ corners: plane(targetPct) }, { corners: plane(maxLossPct), failed: true }],
    caption: {
      en: `<strong>ONE STRATEGY, ${size} ACCOUNTS</strong> · simulation: ${WIN_RATE * 100}% win rate, ${REWARD}:1 reward, ${RISK}% risk per trade`,
      es: `<strong>UNA ESTRATEGIA, ${size} CUENTAS</strong> · simulación: ${WIN_RATE * 100}% de acierto, ratio ${String(REWARD).replace(".", ",")}:1, ${RISK}% de riesgo por operación`,
    },
  };
}
