/**
 * The "What's new" pop-up: shown once on opening the app after an update, listing every version
 * released since the one the user last saw. The version seen is kept in meta.seenVersion, so it
 * follows the user's data to other devices.
 */
import { fmtDate } from "../../core/dates.js";
import { esc } from "../../core/dom.js";
import { markdown } from "../../core/markdown.js";
import { openSheet, sheetHeader } from "../../ui/sheet.js";
import { coffees, state } from "../../data/state.js";
import { saveMeta } from "../../data/storage.js";
import { APP_VERSION, CHANGELOG, cmpVersion } from "./changelog.js";

const NEWS_MAX = 4;   // versions listed at most

function showNews(list) {
  openSheet(`${sheetHeader("What's new")}<div class="sheet-body news">${list.map(e => `<section><h3>Version ${esc(e.v)} <span>${esc(fmtDate(e.date))}</span></h3>
    <ul>${e.items.map(t => `<li class="md">${markdown(t)}</li>`).join("")}</ul></section>`).join("")}</div>
    <div class="sheet-foot"><button class="btn primary" type="button" data-act="close-sheet">Got it</button></div>`, { pop: true });
}

/* On start-up, after the first page is drawn. New users start on the current version without a pop-up.
   later: something else opens now (a share link); keep the news for the next start. */
export function newsOnStart(later) {
  const seen = state.meta.seenVersion;
  if (seen && cmpVersion(seen, APP_VERSION) >= 0) {
    return;
  }
  const returning = seen || (!state.demo && coffees().length) || state.meta.demoOff || Object.keys(state.meta.badges).length;
  if (later && returning) {
    return;
  }
  state.meta.seenVersion = APP_VERSION;
  saveMeta();
  if (!returning) {
    return;
  }
  const list = seen ? CHANGELOG.filter(e => cmpVersion(e.v, seen) > 0) : CHANGELOG.slice(0, 1);
  showNews(list.slice(0, NEWS_MAX));
}

export const newsActions = {
  "whats-new": () => showNews(CHANGELOG)
};
