/**
 * Pouring stages as a compact table: one line per stage with its start, duration, grams, valve position (methods
 * with valve:true) and note. The preparation page shows just the table; in the form each line opens to edit it.
 */
import { esc } from "../../core/dom.js";
import { fmtNum } from "../../core/format.js";
import { num } from "../../core/validate.js";
import { durationField, fieldType } from "../../ui/field-types.js";
import { icon } from "../../ui/icons.js";
import { VALVE, methodById } from "../../domain/brew-methods.js";

const orDash = v => v ? esc(v) : `<i>–</i>`;

const stageCells = (x, m) => {
  const g = num(x.g, 0, 50000);
  return `<b class="num">${orDash(x.t)}</b><span class="num">${orDash(x.dur)}</span><span class="num">${orDash(g == null ? "" : fmtNum(g, 0) + " g")}</span>
    ${m.valve ? `<span>${x.valve ? `<span class="valve ${x.valve}">${VALVE[x.valve]}</span>` : orDash("")}</span>` : ""}${x.note ? `<span class="st-note">${esc(x.note)}</span>` : ""}`;
};

const tableClass = m => `stages${m.valve ? " has-valve" : ""}`;
const stageHead = m => `<div class="stage-line stage-head"><span>Start</span><span>Lasts</span><span>Pour to</span>${m.valve ? "<span>Valve</span>" : ""}</div>`;

/* Read-only, for the page of one preparation. */
export const stageTable = (stages, m) => `<div class="cmp ${tableClass(m)}">${stageHead(m)}${stages.map(x => `<div class="stage-line">${stageCells(x, m)}</div>`).join("")}</div>`;

/* In the form: the table with an editor folded into every line. */
export const stageEditor = (stages, m) => `<div class="${tableClass(m)} editing">${stageHead(m)}<div class="stage-list" id="stage-list" data-sort>${stages.map(x => stageRow(x, m)).join("")}</div></div>`;

let stageN = 0;

function stageRow(x, m) {
  const n = ++stageN, field = (id, label, input) => `<div class="f"><label for="${id}-${n}">${label}</label>${input}</div>`;
  const valve = m.valve
    ? `<div class="f"><span class="lbl">Valve</span><div class="seg">${["", ...Object.keys(VALVE)].map(v => `<label><input type="radio" name="st-v-${n}" data-valve value="${v}" ${(x.valve || "") === v ? "checked" : ""}><span>${v ? VALVE[v] : "Not set"}</span></label>`).join("")}</div></div>`
    : `<input type="hidden" data-valve value="${esc(x.valve)}">`;   // kept in case the method is changed back
  return `<details class="stage sortable" name="stage"><summary><span class="grip" aria-hidden="true">${icon("grip", 18)}</span><span class="stage-line">${stageCells(x, m)}</span></summary>
    <div class="stage-edit"><div class="grid3">${field("st-t", "Start", durationField(`id="st-t-${n}" name="st-t" maxlength="8" placeholder="0:45" value="${esc(x.t)}"`))}
      ${field("st-d", "Lasts", durationField(`id="st-d-${n}" name="st-d" maxlength="8" placeholder="0:30" value="${esc(x.dur)}"`))}
      ${field("st-g", "Pour to", `<input id="st-g-${n}" name="st-g" type="text" ${fieldType("decimal")} value="${x.g ?? ""}">`)}</div>
      ${valve}${field("st-n", "Note", `<input id="st-n-${n}" name="st-n" type="text" maxlength="40" placeholder="Bloom, swirl…" value="${esc(x.note)}">`)}
      <button class="btn small ghost" type="button" data-act="stage-del">${icon("trash", 18)}Remove stage</button></div></details>`;
}

const methodOnScreen = () => methodById((document.querySelector("#brew-form [name=method]:checked") || {}).value);

/* Adds a line to the form. open: unfold it and start typing. */
export function addStage(x, open) {
  const list = document.querySelector("#stage-list");
  list.insertAdjacentHTML("beforeend", stageRow(x, methodOnScreen()));
  if (open) {
    const row = list.lastElementChild;
    closeStages();
    row.open = true;
    row.querySelector("[name=st-t]").focus();
  }
}

export const setStages = stages => {
  document.querySelector("#stage-list").innerHTML = stages.map(x => stageRow(x, methodOnScreen())).join("");
};

const closeStages = () => document.querySelectorAll("#stage-list .stage[open]").forEach(r => { r.open = false; });

const readStage = r => {
  const v = name => r.querySelector(`[name=${name}]`).value;
  return { t: v("st-t"), dur: v("st-d"), g: v("st-g"), note: v("st-n"), valve: (r.querySelector("[data-valve]:checked, [data-valve][type=hidden]") || {}).value || "" };
};

/* The stages as they are on screen now. */
export const stagesOnScreen = () => [...document.querySelectorAll("#stage-list .stage")].map(readStage);

/* Keeps a line up to date while its fields are edited; el is the field that changed. */
export function stageEdited(el) {
  const row = el.closest?.("#stage-list .stage");
  if (row) {
    row.querySelector(".stage-line").innerHTML = stageCells(readStage(row), methodOnScreen());
  }
}
