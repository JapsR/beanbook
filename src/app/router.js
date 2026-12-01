/**
 * Hash-based routing: #coffees, #journal, #badges, #data, #coffee-<id>, #brew-<id>.
 */
import { closeSheet, dismissSheet, sheetChanged } from "../ui/sheet.js";
import { render } from "./render.js";

let cur = "coffees";

export const TABS = [["coffees", "Coffees", "bean"], ["journal", "Journal", "book"], ["badges", "Badges", "medal"], ["data", "Data", "data"]];

export function route() {
  if (cur.startsWith("coffee-")) {
    return { v: "coffee", id: cur.slice(7) };
  }
  if (cur.startsWith("brew-")) {
    return { v: "brew", id: cur.slice(5) };
  }
  return { v: TABS.some(t => t[0] === cur) ? cur : "coffees" };
}

export function go(h) {
  cur = h;
  try {
    if (location.hash.slice(1) !== h) {
      location.hash = h;
    }
  } catch (e) {
  }
  render(true);
}

export const setCurrentRoute = h => {
  cur = h;
};

export const onHashChange = () => {
  const h = location.hash.slice(1) || "coffees";   // the first history entry has no hash: the coffee list
  if (h === cur) {
    return;
  }
  if (sheetChanged()) {
    // back gesture with an unsaved form open: stay put and ask; go on only if the user discards it
    history.replaceState(null, "", "#" + cur);
    dismissSheet(() => go(h));
    return;
  }
  cur = h;
  closeSheet();
  render(true);
};
