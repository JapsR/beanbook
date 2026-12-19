/**
 * A recipe someone shared: one line that unfolds into the whole recipe. Used on the coffee page and in the
 * preview of a share link.
 */
import { esc } from "../../core/dom.js";
import { fmtNum, fmtRate } from "../../core/format.js";
import { markdown } from "../../core/markdown.js";
import { icon } from "../../ui/icons.js";
import { pips, recipe } from "../../ui/components.js";
import { ADV, RETIRED } from "../../domain/brew-methods.js";
import { ratio } from "../../domain/records.js";
import { stageTable } from "../brews/stage-rows.js";

/* m: its brew method. coffeeId: the coffee it is kept on; without it (a preview) there are no buttons. */
export function recipeCard(r, m, coffeeId) {
  const kv = (k, v) => `<div class="kv"><span>${k}</span><b class="num">${esc(v)}</b></div>`;
  const rows = [["Coffee", r.dose ? fmtNum(r.dose) + " g" : ""], [m.out || "Water", r.water ? fmtNum(r.water, 0) + " g" : ""], ["Ratio", ratio(r)], ["Temp", r.temp ? fmtNum(r.temp, 0) + " °C" : ""],
    ["Time", r.time], ["Grind", r.grind], ...[...(ADV[m.id] || []), ...(RETIRED[m.id] || [])].map(d => [d.l, r.extra[d.k]])].filter(x => x[1] != null && x[1] !== "");
  const ref = `data-id="${r.id}" data-coffee="${coffeeId}"`;
  return `<details class="recipe"><summary class="card"><span class="mtile" style="--mc:${m.c}">${esc(m.ab)}</span>
    <span class="body"><span class="t">${esc(m.name)}</span><span class="m num">${esc(recipe(r) || "No recipe details")}</span></span>
    ${r.rating != null ? `<span class="score"><b class="num">${fmtRate(r.rating)}</b>${pips(r.rating)}<small>their rating</small></span>` : ""}${icon("chev", 18)}</summary>
    <div class="recipe-body"><div>${rows.map(([k, v]) => kv(k, v)).join("")}</div>
    ${r.stages.length ? `${stageTable(r.stages, m)}` : ""}
    ${r.flavors.length ? `<div class="tags">${r.flavors.map(f => `<span class="tag">${esc(f)}</span>`).join("")}</div>` : ""}
    ${r.notes ? `<div class="md recipe-notes">${markdown(r.notes)}</div>` : ""}
    ${coffeeId ? `<div class="row-btns"><button class="btn small primary" type="button" data-act="brew-recipe" ${ref}>${icon("cup", 18)}Brew this</button><button class="btn small danger" type="button" data-act="ask-del-recipe" ${ref}>${icon("trash", 18)}Remove</button></div>` : ""}</div></details>`;
}
