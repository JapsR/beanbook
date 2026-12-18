/**
 * Advanced brew fields: collapsible sections (pouring stages, the method's options) that the user can put in
 * any order by dragging (ui/drag-sort.js), as can the rows and items inside them. The order of sections and
 * items is remembered per method in meta.advOrder (a list of keys: "stages", "options" and the item keys), and
 * which sections are collapsed in meta.advClosed (kept as soon as a section is opened or closed).
 */
import { $, esc } from "../../core/dom.js";
import { durationField, fieldType } from "../../ui/field-types.js";
import { icon } from "../../ui/icons.js";
import { ADV, advItems, methodById, retiredExtra } from "../../domain/brew-methods.js";
import { state } from "../../data/state.js";
import { saveMeta } from "../../data/storage.js";

let stageN = 0;
const grip = `<span class="grip" aria-hidden="true">${icon("grip", 18)}</span>`;

export const stageRow = x => {
  const n = ++stageN;
  x = x || {};
  return `<div class="stage sortable">${grip}${durationField(`id="st-t-${n}" name="st-t" maxlength="8" placeholder="0:45" aria-label="Start time" value="${esc(x.t)}"`)}${durationField(`id="st-d-${n}" name="st-d" maxlength="8" placeholder="0:30" aria-label="Duration" value="${esc(x.dur)}"`)}<input id="st-g-${n}" name="st-g" type="text" ${fieldType("decimal")} placeholder="g" aria-label="Pour to grams" value="${x.g ?? ""}"><input id="st-n-${n}" name="st-n" type="text" maxlength="40" placeholder="Note: bloom, swirl…" aria-label="Stage note" value="${esc(x.note)}"><button class="ib" type="button" data-act="stage-del" aria-label="Remove stage">${icon("close", 18)}</button></div>`;
};

/* The order the user last left this method's items in. */
export const savedAdvOrder = id => ((state.meta.advOrder || {})[methodById(id).id]);

const optInput = (d, attrs) => d.t === "dur" ? durationField(attrs) : `<input type="text" ${fieldType(d.t === "num" ? "decimal" : "")} ${attrs}>`;

const optField = (d, ex) => d.t === "seg"
  ? `<div class="f wide"><span class="lbl">${d.l}</span><div class="seg">${["", ...d.o].map((o, i) => `<label><input type="radio" name="ex-${d.k}" id="ex-${d.k}-${i}" value="${o}" ${(ex[d.k] || "") === o ? "checked" : ""}><span>${o || "Not set"}</span></label>`).join("")}</div></div>`
  : `<div class="f"><label for="ex-${d.k}">${d.l}</label>${optInput(d, `id="ex-${d.k}" name="ex-${d.k}" maxlength="20" placeholder="${d.ph || ""}" value="${esc(ex[d.k] ?? "")}"`)}</div>`;

/* The sections the user last left collapsed for this method. */
const closedAdv = id => ((state.meta.advClosed || {})[methodById(id).id]) || [];

const section = (key, title, body, id) => `<details class="adv sortable" data-key="${key}" ${closedAdv(id).includes(key) ? "" : "open"}><summary>${grip}<span>${esc(title)}</span></summary><div class="adv-body">${body}</div></details>`;

const stagesSection = (stages, id) => section("stages", "Advanced: pouring stages", `<div class="stage hd"><span></span><span>Start</span><span>Duration</span><span>Pour to</span></div>
  <div class="stage-list" id="stage-list" data-sort>${stages.map(stageRow).join("")}</div>
  <div class="row-btns"><button class="btn small" type="button" data-act="stage-add">${icon("plus", 18)}Add stage</button><button class="btn small ghost" type="button" data-act="stage-preset">Bloom + 2 pours</button></div>
  <p class="hint">When each stage starts, how long it lasts and the total grams on the scale when it ends. Fill in only what you need.</p>`, id);

const optItem = (it, ex) => `<div class="opt-item sortable" data-key="${esc(it.key)}">${grip}${optField(it.def, ex)}</div>`;

/**
 * The advanced sections of a method, both collapsible and draggable: its pouring stages and one section with
 * its options, whose items can be dragged too. Sections and items follow the order remembered for the method.
 */
export function advBox(id, stages, ex) {
  const m = methodById(id), opts = advItems(id, savedAdvOrder(id)).filter(it => it.key !== "stages");
  const saved = savedAdvOrder(id) || [], sections = [m.pour ? "stages" : "", opts.length ? "options" : ""].filter(Boolean);
  if (saved.indexOf("options") > -1 && saved.indexOf("options") < saved.indexOf("stages")) {
    sections.reverse();
  }
  return `<div class="adv-items" id="adv-items" data-sort>${sections.map(k => k === "stages" ? stagesSection(stages, id)
    : section("options", `Advanced: ${m.name} options`, `<div class="opt-items" id="opt-items" data-sort>${opts.map(it => optItem(it, ex)).join("")}</div>`, id)).join("")}</div>
    ${sections.length + opts.length > 2 ? `<p class="hint">Hold a section or item and drag it to change the order. The order is kept for ${esc(m.name)}.</p>` : ""}`;
}

/* The stage rows as they are on screen now (kept when switching methods). */
export const stagesOnScreen = () => [...document.querySelectorAll("#stage-list .stage")].map(r => {
  const v = name => r.querySelector(`[name=${name}]`).value;
  return { t: v("st-t"), dur: v("st-d"), g: v("st-g"), note: v("st-n") };
});

/* What the advanced items hold: the options, plus the retired ones this preparation (`old`) already had, and
   the order of the items. */
export function readAdvanced(fd, methodId, old) {
  const extra = Object.fromEntries((ADV[methodById(methodId).id] || []).map(d => [d.k, fd.get("ex-" + d.k)]));
  return {
    extra: { ...(old && old.method === methodId ? retiredExtra(methodId, old.extra) : {}), ...extra },
    order: [...document.querySelectorAll("#adv-items .sortable[data-key]")].map(el => el.dataset.key)
  };
}

/* Rebuilds the items for another method, keeping the stage rows typed so far. */
export function advMethodChanged(id) {
  const box = $("#adv-box");
  if (box) {
    box.innerHTML = advBox(id, stagesOnScreen(), {});
  }
}

/* Opening or closing a section is remembered for the method straight away. */
export function bindAdvSections() {
  document.addEventListener("toggle", e => {
    if (!e.target.matches?.("#adv-items > details[data-key]")) {
      return;
    }
    const method = document.querySelector("#brew-form [name=method]:checked");
    if (!method) {
      return;
    }
    const id = methodById(method.value).id, closed = [...document.querySelectorAll("#adv-items > details[data-key]:not([open])")].map(d => d.dataset.key);
    if (closed.join() !== closedAdv(id).join()) {
      state.meta.advClosed = { ...(state.meta.advClosed || {}), [id]: closed };
      saveMeta();
    }
  }, true);
}
