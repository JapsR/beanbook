/**
 * The process of a coffee: one or more from a list (natural + decaf), or your own.
 *
 * It is stored as one text, "Natural + Decaf", so every release can read it. In the form it is a single field
 * that unfolds into the choices.
 */
import { $, esc } from "../../core/dom.js";
import { str } from "../../core/validate.js";
import { PROCESSES } from "../../domain/vocabulary.js";
import { coffees } from "../../data/state.js";

const JOIN = " + ";
const splitProcess = p => String(p || "").split(JOIN).map(x => x.trim()).filter(Boolean);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

let processN = 0;
const option = (p, on) => `<label class="opt"><input type="checkbox" name="process" id="pr-${++processN}" value="${esc(p)}" ${on ? "checked" : ""}><span>${esc(p)}</span></label>`;

/* The standard processes, then every own one used before, then this coffee's. */
const choices = mine => [...coffees().filter(c => !c.demo).flatMap(c => splitProcess(c.process)), ...mine]
  .reduce((l, p) => l.some(x => same(x, p)) ? l : [...l, p], [...PROCESSES]);

export const processButton = p => `<div class="f"><label for="c-process">Process</label><button class="pick" type="button" id="c-process" data-act="process-open" aria-expanded="false" aria-controls="c-process-box"><span>${esc(p || "Not sure")}</span></button></div>`;

export function processChoices(p) {
  const mine = splitProcess(p);
  return `<div class="f" id="c-process-box" data-was="${esc(p)}" hidden><div class="opts" id="process-opts">${choices(mine).map(x => option(x, mine.some(m => same(m, x)))).join("")}<button class="opt-add" type="button" data-act="new-process" id="new-process-btn">+ Custom</button></div>
    <div class="add-row" id="new-process-row" hidden><input id="new-process-name" type="text" maxlength="40" placeholder="e.g. Yeast-inoculated natural" aria-label="Your own process" autocomplete="off"><button class="btn small primary" type="button" data-act="add-process">Add</button></div>
    <p class="hint">Pick more than one for a mix, such as Natural and Decaf.</p></div>`;
}

/* The ticked processes as one text; the ones the coffee already had keep their order. */
export function readProcess() {
  addProcess();   // typed but not added yet
  const on = [...document.querySelectorAll("#process-opts input:checked")].map(i => i.value), was = splitProcess($("#c-process-box").dataset.was);
  const rank = p => { const i = was.findIndex(w => same(w, p)); return i < 0 ? was.length : i; };
  return on.sort((a, b) => rank(a) - rank(b)).join(JOIN);
}

const showProcess = () => { $("#c-process span").textContent = readProcess() || "Not sure"; };

function addProcess() {
  const inp = $("#new-process-name"), name = str(inp.value, 40);
  if (!name) {
    return;
  }
  const there = [...document.querySelectorAll("#process-opts input")].find(i => same(i.value, name));
  if (there) {
    there.checked = true;
  } else {
    $("#new-process-btn").insertAdjacentHTML("beforebegin", option(name, true));
  }
  inp.value = "";
  $("#new-process-row").hidden = true;
}

/* A process was ticked, or Add / Enter was pressed on an own one. */
export const processChanged = showProcess;

export const processActions = {
  "process-open": (id, el) => {
    const box = $("#c-process-box");
    box.hidden = !box.hidden;
    el.setAttribute("aria-expanded", String(!box.hidden));
  },
  "new-process": () => {
    const r = $("#new-process-row");
    r.hidden = !r.hidden;
    if (!r.hidden) {
      $("#new-process-name").focus();
    }
  },
  "add-process": () => processChanged()
};
