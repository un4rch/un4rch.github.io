// Reads the public FTMO share link at build time. FTMO blocks iframes (frame-ancestors 'self')
// and sends no CORS headers, so the browser cannot load it: the scheduled deploy refreshes it.
import { getSecret } from "astro:env/server";
import snapshot from "../data/ftmo-snapshot.json";

// New account or phase: replace both values with the ones in the new share link.
const LOGIN = "7650495";
const SHARING_CODE = "01a29d2c-0007-728a-aa50-ad96e6d4e34c";

const API = "https://gw2.ftmo.com/public-api/v1";
export const FTMO_SHARE_URL = `https://trader.ftmo.com/metrix/${LOGIN}/share/${SHARING_CODE}`;

interface Money {
  value: number;
  decimal: number;
}

interface MetrixResponse {
  metrixData: {
    info: {
      accountStageType: string;
      accountStatus: string;
      productLine: string;
      initialBalance: Money;
    };
    statistics: {
      tradesCount: number;
      winRate: { value: number } | null;
      profitFactor: number | null;
    };
    objectives: {
      profit: { limit: Money } | null;
      maxLoss: { limit: Money };
      maxDailyLoss: { limit: Money };
      minTradingDays: { limit: number; result: number } | null;
    };
    timestamp: string;
    currency: string;
  };
}

interface BalanceCurveResponse {
  balanceCurve: { balance: number[]; time: string[] };
}

export interface TrackRecord {
  stage: string;
  status: string;
  productLine: string;
  currency: string;
  initialBalance: number;
  trades: number;
  winRate: number | null;
  profitFactor: number | null;
  /** Objectives as a percentage of the initial balance; losses are negative. */
  targetPct: number | null;
  maxLossPct: number;
  dailyLossPct: number;
  tradingDays: number;
  minTradingDays: number | null;
  updatedAt: string;
  /** Closed-trade balance; the first point is the initial deposit. */
  curve: { time: string; balance: number }[];
}

const amount = (m: Money): number => m.value / 10 ** m.decimal;

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API}/${path}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`FTMO answered ${res.status} for ${path}`);
  return (await res.json()) as T;
}

async function fetchTrackRecord(): Promise<TrackRecord> {
  const [{ metrixData: m }, { balanceCurve }] = await Promise.all([
    getJson<MetrixResponse>(`metrix/${LOGIN}/${SHARING_CODE}`),
    getJson<BalanceCurveResponse>(`account/${LOGIN}/${SHARING_CODE}/balance-curve`),
  ]);
  const { info, statistics, objectives } = m;
  const initialBalance = amount(info.initialBalance);
  const pct = (limit: Money): number => (amount(limit) / initialBalance) * 100;

  return {
    stage: info.accountStageType,
    status: info.accountStatus,
    productLine: info.productLine,
    currency: m.currency,
    initialBalance,
    trades: statistics.tradesCount,
    winRate: statistics.winRate?.value ?? null,
    profitFactor: statistics.profitFactor,
    targetPct: objectives.profit ? pct(objectives.profit.limit) : null,
    maxLossPct: pct(objectives.maxLoss.limit),
    dailyLossPct: pct(objectives.maxDailyLoss.limit),
    tradingDays: objectives.minTradingDays?.result ?? 0,
    minTradingDays: objectives.minTradingDays?.limit ?? null,
    updatedAt: m.timestamp,
    curve: balanceCurve.balance.map((balance, i) => ({ time: balanceCurve.time[i], balance })),
  };
}

async function load(): Promise<TrackRecord> {
  try {
    return await fetchTrackRecord();
  } catch (error) {
    // A scheduled run only exists to refresh this data: fail it, so the live site is not
    // replaced with an older snapshot.
    if (getSecret("FTMO_STRICT") === "true") throw error;
    console.warn(`[ftmo] Using the committed snapshot: ${(error as Error).message}`);
    return snapshot;
  }
}

let cached: Promise<TrackRecord> | undefined;
export const getTrackRecord = (): Promise<TrackRecord> => (cached ??= load());
