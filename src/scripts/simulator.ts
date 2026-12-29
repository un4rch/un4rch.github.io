// Controls of the simulator in Track record. `draw` sends the new paths to the particle stage.
import type { Lang } from "../data/profile";
import { simulate, START, type Limits, type SimulationResult, type Strategy } from "./simulation";

export interface Simulator {
  table: Float32Array;
  render: (lang: Lang) => void;
}

export function createSimulator(limits: Limits, draw: (table: Float32Array) => void): Simulator {
  const form = document.querySelector<HTMLFormElement>("#sim-form");
  const text = (id: string, value: string): void => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  let strategy: Strategy = { ...START };
  let lang: Lang = "en";
  let result: SimulationResult = simulate(strategy, limits);
  let queued = false;

  const number = (v: number, digits = 0): string =>
    v.toLocaleString(lang === "en" ? "en-GB" : "es-ES", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const percent = (v: number, digits = 0): string => `${number(v, digits)}${lang === "en" ? "%" : "\u00a0%"}`;

  const render = (next: Lang = lang): void => {
    lang = next;
    text("out-winRate", percent(strategy.winRate * 100));
    text("out-reward", `${number(strategy.reward, 1)}\u00a0:\u00a01`);
    text("out-risk", percent(strategy.risk, 2));
    // Both add up to 100 after rounding, and a rare outcome never reads as impossible
    const share = (part: number, rounded: number): string =>
      part > 0 && rounded === 0 ? `<\u00a0${percent(1)}` : part < 1 && rounded === 100 ? `>\u00a0${percent(99)}` : percent(rounded);
    const reach = Math.round(result.reach * 100);
    text("sim-reach", share(result.reach, reach));
    text("sim-fail", share(1 - result.reach, 100 - reach));
    const edge = Math.abs(result.expectancy) < 0.005 ? 0 : result.expectancy;
    text("sim-edge", `${edge > 0 ? "+" : edge < 0 ? "\u2212" : ""}${number(Math.abs(edge), 2)}\u00a0R`);
    text("sim-trades", number(result.medianTrades));
    document.getElementById("sim-bar")?.style.setProperty("width", `${result.reach * 100}%`);
    form?.querySelectorAll<HTMLInputElement>("input").forEach((input) => {
      const { min, max, value } = input;
      input.style.setProperty("--at", `${((Number(value) - Number(min)) / (Number(max) - Number(min))) * 100}%`);
    });
  };

  const read = (name: keyof Strategy): number => Number(form?.querySelector<HTMLInputElement>(`[name="${name}"]`)?.value);
  form?.addEventListener("submit", (e) => e.preventDefault());
  form?.addEventListener("input", () => {
    strategy = { winRate: read("winRate") / 100, reward: read("reward"), risk: read("risk") };
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      result = simulate(strategy, limits);
      render();
      draw(result.table);
    });
  });
  // Browsers keep the sliders where they were after a reload
  form?.reset();

  return { table: result.table, render };
}
