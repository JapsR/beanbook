/**
 * Maps every data-act="<name>" in the markup to its handler. Feature folders own their handlers; navigation lives here.
 */
import { discardSheet, dismissSheet, keepEditing, scrimTapped } from "../ui/sheet.js";
import { typeColon } from "../ui/field-types.js";
import { ui } from "../data/state.js";
import { backupActions } from "../features/backup/backup-actions.js";
import { badgeActions } from "../features/badges/badge-actions.js";
import { brewActions } from "../features/brews/brew-actions.js";
import { coffeeActions } from "../features/coffees/coffee-actions.js";
import { processActions } from "../features/coffees/process-field.js";
import { itemMenuActions } from "../features/item-menu/item-menu.js";
import { photoActions } from "../features/photos/photo-actions.js";
import { shareActions } from "../features/share/share-actions.js";
import { newsActions } from "../features/whats-new/whats-new.js";
import { boot } from "./main.js";
import { fab, render } from "./render.js";
import { go } from "./router.js";

export const actions = {
  ...coffeeActions, ...processActions, ...brewActions, ...photoActions, ...badgeActions, ...backupActions, ...itemMenuActions, ...newsActions, ...shareActions,
  tab: id => go(id), open: id => go(id), "close-sheet": () => dismissSheet(), scrim: () => scrimTapped(), "discard-keep": () => keepEditing(), "discard-yes": () => discardSheet(),
  fab: () => {
    const d = fab.dataset.do;
    actions[d] && actions[d](fab.dataset.id);
  },
  filter: id => {
    ui.filter = id;
    render();
  }, jm: id => {
    ui.jm = id;
    render();
  },
  "type-colon": (id, el) => typeColon(el),
  retry: () => boot()
};
