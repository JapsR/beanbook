/**
 * What someone shared: a preview first, saved only when the user says so.
 * A coffee is added to the shelf, or its recipes to the same coffee when that is already there. A preparation on
 * its own is kept as a recipe on a coffee the user picks.
 */
import { dayOf, localStamp } from "../../core/dates.js";
import { $, esc } from "../../core/dom.js";
import { fmtNum } from "../../core/format.js";
import { markdown } from "../../core/markdown.js";
import { thumb } from "../../ui/components.js";
import { icon } from "../../ui/icons.js";
import { closeSheet, openSheet, sheetHeader } from "../../ui/sheet.js";
import { toast } from "../../ui/toast.js";
import { customs, methodById } from "../../domain/brew-methods.js";
import { RECIPES_MAX, normCoffee } from "../../domain/records.js";
import { shareDataIn, unpackShare } from "../../domain/share.js";
import { ROASTN, ROASTV } from "../../domain/vocabulary.js";
import { dropDemo } from "../../data/demo-data.js";
import { coffees, state } from "../../data/state.js";
import { Store, saveMeta } from "../../data/storage.js";
import { checkBadges } from "../badges/badge-progress.js";
import { brewForm } from "../brews/brew-form.js";
import { coffeeForm } from "../coffees/coffee-form.js";
import { go } from "../../app/router.js";
import { recipeCard } from "./recipe-card.js";

let received = null;   // { coffee, recipes, methods, newer, data }

const myCoffees = () => coffees().filter(c => !c.demo);
const sameCoffee = c => {
  const key = x => [x.name, x.roaster].map(s => s.trim().toLowerCase()).join("|");
  return myCoffees().find(x => key(x) === key(c));
};

/* On iPhones a link opens in Safari, which does not see the data of the app on the Home Screen. */
const inSafariTab = () => navigator.standalone === false && navigator.maxTouchPoints > 0;

/* fromLink: opened as a web address, not pasted in the app. */
export async function openReceived(data, fromLink) {
  const r = await unpackShare(data);
  if (!r) {
    openSheet(`${sheetHeader("This link doesn't work")}<div class="sheet-body"><p class="hint" style="font-size:15px">Part of it seems to be missing. Some chat apps cut off long links. Ask for it again, or copy the whole link and paste it under Add from a link.</p></div>
      <div class="sheet-foot"><button class="btn" type="button" data-act="add-from-link">Add from a link</button><button class="btn primary" type="button" data-act="close-sheet">Close</button></div>`);
    return;
  }
  received = { ...r, data };
  const c = r.coffee, n = r.recipes.length, mine = c && sameCoffee(c), methodOf = id => r.methods.find(m => m.id === id) || methodById(id);
  const rows = c ? [["Roast", c.roast && ROASTN[ROASTV.indexOf(c.roast)]], ["Process", c.process], ["Region", c.region], ["Producer", c.producer], ["Variety", c.variety], ["Altitude", c.altitude ? fmtNum(c.altitude, 0) + " m" : ""],
    ["Roasted for", { filter: "Filter", espresso: "Espresso", omni: "Filter and espresso" }[c.roastFor]], ["Roaster's notes", c.roasterNotes]].filter(x => x[1]) : [];
  const btn = (act, label, main) => `<button class="btn${main ? " primary" : ""}" type="button" data-act="${act}">${label}</button>`;
  const foot = !c ? btn("received-pick", "Choose a coffee", true)
    : mine ? btn("received-new", "Add as new", false) + (n ? btn("received-merge", n === 1 ? "Add the recipe" : "Add the recipes", true) : btn("close-sheet", "Close", true))
      : btn("received-new", "Add to my coffees", true);
  openSheet(`${sheetHeader("Shared with you")}<div class="sheet-body">
    ${c ? `<div class="card">${thumb(c)}<span class="body"><span class="t">${esc(c.name)}</span><span class="m">${esc([c.roaster, c.origin].filter(Boolean).join(" · "))}</span></span></div>
    ${rows.length ? `<div class="cmp">${rows.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${esc(v)}</b></div>`).join("")}</div>` : ""}
    ${c.notes ? `<div class="f"><span class="lbl">Their notes</span><div class="note md share-note">${markdown(c.notes)}</div></div>` : ""}` : ""}
    ${n ? `<div class="f"><span class="lbl">${n === 1 ? "Recipe" : n + " recipes"}</span><div class="list">${r.recipes.map(x => recipeCard(x, methodOf(x.method))).join("")}</div></div>` : ""}
    ${mine ? `<p class="hint">You already have this coffee.${n ? " Add the recipe" + (n === 1 ? "" : "s") + " to it, or add the coffee a second time." : ""}</p>` : ""}
    ${!c ? `<p class="hint">Choose which of your coffees you want to brew it with.</p>` : ""}
    ${r.newer ? `<p class="hint">This was shared from a newer version of Beanbook. Some details may not be shown.</p>` : ""}
    ${fromLink && inSafariTab() ? `<div class="banner"><p>Is Beanbook on your Home Screen? Then add this there: copy the link and use <b>Add from a link</b> on its Data page.</p><button class="btn small" type="button" data-act="received-copy">Copy</button></div>` : ""}
  </div><div class="sheet-foot">${foot}</div>`);
}

export function openPaste() {
  openSheet(`${sheetHeader("Add from a link")}<div class="sheet-body"><div class="f"><label for="paste-link">Paste the link, or the whole message</label>
    <textarea id="paste-link" rows="4" placeholder="https://…#share-…" autocapitalize="off" autocomplete="off" spellcheck="false"></textarea></div>
    <p class="hint">You see what is in it before anything is added.</p></div>
    <div class="sheet-foot"><button class="btn primary" type="button" data-act="paste-open">Open</button></div>`);
  $("#paste-link").focus();
}

export function openPasted() {
  const data = shareDataIn($("#paste-link").value);
  if (!data) {
    toast("There is no Beanbook share link in that text.");
    return;
  }
  openReceived(data);
}

export const receivedData = () => received ? received.data : "";

/* Custom methods the recipes need become the user's own. */
function keepMethods() {
  if (received.methods.length) {
    state.meta.methods = [...customs(), ...received.methods];
    saveMeta();
  }
}

/* Adds the recipes a coffee does not have yet; returns how many. */
function addRecipes(c, list) {
  const what = ({ id, addedAt, ...r }) => JSON.stringify(r), have = new Set(c.recipes.map(what));
  const add = list.filter(r => !have.has(what(r))).slice(0, Math.max(0, RECIPES_MAX - c.recipes.length));
  if (add.length) {
    c.recipes = [...add, ...c.recipes];
    Store.put("c_" + c.id, c);
  }
  return add.length;
}

export function saveReceivedCoffee() {
  if (!received || !received.coffee) {
    return;
  }
  dropDemo();
  keepMethods();
  const c = normCoffee({ ...received.coffee, recipes: received.recipes, bought: dayOf(localStamp()), createdAt: Date.now() });
  received = null;
  state.coffees[c.id] = c;
  Store.put("c_" + c.id, c);
  closeSheet();
  go("coffee-" + c.id);
  toast("Coffee added");
  checkBadges();
}

const addedText = (n, c) => n ? (n === 1 ? "Recipe added" : n + " recipes added") : c.recipes.length >= RECIPES_MAX ? `A coffee can hold ${RECIPES_MAX} recipes. Remove one first.` : "You already have this recipe";

export function mergeReceived() {
  const c = received && received.coffee && sameCoffee(received.coffee);
  if (!c) {
    return;
  }
  keepMethods();
  const n = addRecipes(c, received.recipes);
  received = null;
  closeSheet();
  go("coffee-" + c.id);
  toast(addedText(n, c));
}

export function pickForReceived() {
  if (!received) {
    return;
  }
  const l = myCoffees().sort((a, b) => (a.finished - b.finished) || (b.createdAt - a.createdAt));
  openSheet(`${sheetHeader("Which coffee?")}<div class="sheet-body"><div class="list">
    <button class="card" type="button" data-act="received-for-new"><span class="mtile" style="--mc:var(--accent)">${icon("plus", 20)}</span><span class="body"><span class="t">A new coffee</span><span class="m">Add the bag first</span></span></button>
    ${l.map(c => `<button class="card" type="button" data-act="received-for" data-id="${c.id}">${thumb(c)}<span class="body"><span class="t">${esc(c.name)}</span><span class="m">${esc([c.roaster, c.finished ? "Finished" : ""].filter(Boolean).join(" · "))}</span></span></button>`).join("")}</div></div>`);
}

export function receivedForNew() {
  if (received) {
    keepMethods();
    coffeeForm(null, received.recipes);
    received = null;
  }
}

/* Keeps the recipe on the coffee and opens a new preparation filled in with it. */
export function receivedFor(id) {
  const c = state.coffees[id];
  if (!received || !c) {
    return;
  }
  keepMethods();
  const list = received.recipes, n = addRecipes(c, list);
  received = null;
  go("coffee-" + id);
  brewForm(id, list[0], "shared");
  toast(addedText(n, c));
}

export function deleteRecipe(coffeeId, id) {
  const c = state.coffees[coffeeId];
  if (c) {
    c.recipes = c.recipes.filter(r => r.id !== id);
    Store.put("c_" + coffeeId, c);
  }
}
