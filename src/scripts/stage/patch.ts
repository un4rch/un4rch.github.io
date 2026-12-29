// The adversarial patch: dragged (or clicked) onto the truck by the visitor. If nobody touches it,
// the scroll puts it there, so the story is complete either way.
import { mulberry } from "../simulation";

interface Target {
  x: number;
  y: number;
  /** Side of the patch on the truck, in pixels. */
  size: number;
  /** Half the width of the truck, in pixels. */
  half: number;
}

export interface Patch {
  /** Moves the patch and returns how much of the truck the model misses, 0–1. */
  update: (target: Target, shown: number, progress: number, dt: number) => number;
}

const CELLS = 12;
/** Scroll progress of the scene at which it places itself. */
const AUTO = 0.68;

/** `changed` runs after each action of the visitor, for pages that only draw on demand. */
export function createPatch(button: HTMLButtonElement, tray: HTMLElement, calm: boolean, changed: () => void): Patch {
  const art = button.querySelector("canvas")?.getContext("2d");
  const random = mulberry(5);
  if (art) {
    art.canvas.width = art.canvas.height = CELLS;
    for (let i = 0; i < CELLS * CELLS; i++) {
      art.fillStyle = `rgb(${[0, 0, 0].map(() => Math.round(40 + random() * 215)).join()})`;
      art.fillRect(i % CELLS, Math.floor(i / CELLS), 1, 1);
    }
  }

  const scene = tray.closest<HTMLElement>("#projects");
  let placed = false;
  let touched = false;
  let ghost = 0;
  let drag: { id: number; dx: number; dy: number; moved: number } | null = null;
  let at: { x: number; y: number; size: number } | null = null;
  let goal: Target = { x: 0, y: 0, size: 60, half: 60 };

  const place = (on: boolean): void => {
    placed = on;
    button.setAttribute("aria-pressed", String(on));
    scene?.classList.toggle("patched", on);
    changed();
  };

  button.addEventListener("pointerdown", (e) => {
    if (!at) return;
    drag = { id: e.pointerId, dx: at.x - e.clientX, dy: at.y - e.clientY, moved: 0 };
    button.setPointerCapture(e.pointerId);
    button.classList.add("dragging");
  });
  button.addEventListener("pointermove", (e) => {
    if (!drag || !at || e.pointerId !== drag.id) return;
    const [x, y] = [e.clientX + drag.dx, e.clientY + drag.dy];
    drag.moved += Math.hypot(x - at.x, y - at.y);
    at.x = x;
    at.y = y;
    touched = true;
    if (drag.moved > 6 && placed) place(false);
    else changed();
  });
  const drop = (e: PointerEvent): void => {
    if (!drag || !at || e.pointerId !== drag.id) return;
    button.classList.remove("dragging");
    touched = true;
    const { moved } = drag;
    drag = null;
    if (moved < 6) place(!placed);
    else place(Math.abs(at.x - goal.x) < goal.half * 1.25 && Math.abs(at.y - goal.y) < goal.half * 1.7);
  };
  button.addEventListener("pointerup", drop);
  button.addEventListener("pointercancel", drop);
  // Keyboard
  button.addEventListener("click", (e) => {
    if (e.detail !== 0) return;
    touched = true;
    place(!placed);
  });

  return {
    update(target, shown, progress, dt) {
      goal = target;
      if (progress < -0.3 || progress > 1.5) touched = false;
      if (!touched && !drag && !calm && placed !== progress > AUTO) place(progress > AUTO);

      const home = tray.getBoundingClientRect();
      const pin = tray.closest(".proj-pin")!.getBoundingClientRect();
      const rest = { x: home.left - pin.left + home.width / 2, y: home.top - pin.top + home.height / 2, size: home.width };
      const to = placed ? target : rest;
      at ??= { ...rest };
      const k = calm ? 1 : 1 - Math.exp(-dt * (placed ? 11 : 8));
      if (!drag) {
        at.x += (to.x - at.x) * k;
        at.y += (to.y - at.y) * k;
      }
      at.size += (to.size - at.size) * k;
      button.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -50%) scale(${at.size / 100})`;
      button.style.opacity = shown.toFixed(3);
      button.style.visibility = shown > 0.02 ? "visible" : "hidden";

      // It has to land before the model misses the truck
      const landed = placed && Math.hypot(at.x - target.x, at.y - target.y) < target.half * 0.35;
      ghost = calm ? Number(placed) : Math.max(0, Math.min(1, ghost + (landed ? dt / 1.5 : -dt / 0.8)));
      return ghost;
    },
  };
}
