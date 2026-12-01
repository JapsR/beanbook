/**
 * Bottom sheets on phones, centred dialogs on wide screens.
 *
 * Forms opened in a sheet can be guarded (guardSheet): closing one the user has changed, by tapping
 * beside it, the close button, Escape or the back gesture, first asks whether to discard it.
 * A tap beside the sheet while the keyboard is open only closes the keyboard.
 */
import { $, esc } from "../core/dom.js";
import { icon } from "./icons.js";

export const sheetRoot = $("#sheet-root");

let guard = null, onDiscard = null, scrimHidesKeyboard = false;

/* Everything the user can change in a form, as one string: field values, ticks, photos and the timer. */
const formState = f => [...f.elements].map(e => e.type === "checkbox" || e.type === "radio" ? +e.checked : e.type === "file" ? "" : e.value).join("\u0001")
  + "|" + [...f.querySelectorAll("img")].map(i => i.src.length).join(",") + "|" + ($("output", f) || {}).textContent;

/* Call once the form in the open sheet is filled in; what: "preparation" or "coffee". */
export function guardSheet(form, what) {
  guard = { form, what, start: formState(form) };
}

export const sheetChanged = () => !!(guard && guard.form.isConnected && formState(guard.form) !== guard.start);

export function openSheet(html, o = {}) {
  guard = null;
  sheetRoot.innerHTML = `<div class="scrim" data-act="scrim"></div><section class="sheet ${o.pop ? "pop" : ""}" role="dialog" aria-modal="true">${html}</section>`;
  sheetRoot.classList.add("open");
}

export function closeSheet() {
  guard = onDiscard = null;
  sheetRoot.classList.remove("open");
  sheetRoot.innerHTML = "";
}

/* The user asks to close the sheet: ask first if they changed the form in it. then: runs after closing. */
export function dismissSheet(then) {
  if (!sheetRoot.classList.contains("open")) {
    then?.();
    return;
  }
  if (!sheetChanged()) {
    closeSheet();
    then?.();
    return;
  }
  onDiscard = then || null;
  if ($(".discard", sheetRoot)) {
    return;
  }
  const editing = !!guard.form.dataset.id;
  sheetRoot.insertAdjacentHTML("beforeend", `<div class="discard"><div class="discard-box" role="alertdialog" aria-modal="true" aria-labelledby="discard-t">
    <h3 id="discard-t">${editing ? "Discard your changes?" : `Discard this ${guard.what}?`}</h3>
    <p>${editing ? "The changes you made are not saved yet." : `This ${guard.what} is not saved yet.`}</p>
    <div class="discard-btns"><button class="btn" type="button" data-act="discard-keep">Keep editing</button><button class="btn danger" type="button" data-act="discard-yes">Discard</button></div></div></div>`);
  $("[data-act=discard-keep]", sheetRoot).focus();
}

export function keepEditing() {
  $(".discard", sheetRoot)?.remove();
  onDiscard = null;
}

export function discardSheet() {
  const then = onDiscard;
  closeSheet();
  then?.();
}

/* pointerdown on the dark area beside the sheet: was a text field (and the keyboard) active? */
export function scrimPressed(typing) {
  scrimHidesKeyboard = typing;
}

export function scrimTapped() {
  if (scrimHidesKeyboard) {   // this tap only closed the keyboard
    scrimHidesKeyboard = false;
    return;
  }
  dismissSheet();
}

export function confirmSheet(title, text, label, act, id) {
  openSheet(`<div class="sheet-head"><h2>${esc(title)}</h2></div><div class="sheet-body"><p class="hint" style="font-size:15px">${esc(text)}</p></div>
  <div class="sheet-foot"><button class="btn" type="button" data-act="close-sheet">Cancel</button><button class="btn primary" type="button" data-act="${act}" data-id="${id || ""}">${esc(label)}</button></div>`);
}

export const sheetHeader = t => `<div class="sheet-head"><h2>${t}</h2><button class="ib" type="button" data-act="close-sheet" aria-label="Close">${icon("close")}</button></div>`;
