// List with one row open at a time (Projects, Skills). By default a click opens its row; when the
// section is pinned, the particle stage takes over and travels to that point of the scroll instead.
export interface PickList {
  active: number;
  show: (index: number) => void;
  onPick: (index: number) => void;
}

export function createPickList(section: string, row: string, trigger: string): PickList {
  const root = document.querySelector<HTMLElement>(section);
  const rows = [...(root?.querySelectorAll<HTMLElement>(row) ?? [])];
  const triggers = rows.map((el) => el.querySelector<HTMLButtonElement>(trigger));

  const list: PickList = {
    active: 0,
    show(index) {
      if (index === list.active) return;
      list.active = index;
      if (root) root.dataset.active = String(index);
      rows.forEach((el, i) => {
        el.classList.toggle("active", i === index);
        triggers[i]?.setAttribute("aria-expanded", String(i === index));
      });
    },
    onPick: (index) => list.show(index),
  };
  triggers.forEach((el, i) => el?.addEventListener("click", () => list.onPick(i)));
  return list;
}
