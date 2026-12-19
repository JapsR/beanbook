/**
 * The Share sheet: pick what goes along, then copy the link or hand it to another app.
 * The link is remade on every change, so it is ready when a button is tapped (browsers only allow copying
 * and sharing directly in response to a tap).
 */
import { fmtDay } from "../../core/dates.js";
import { $, esc } from "../../core/dom.js";
import { fmtRate } from "../../core/format.js";
import { recipe } from "../../ui/components.js";
import { icon } from "../../ui/icons.js";
import { openSheet, sheetHeader } from "../../ui/sheet.js";
import { toast } from "../../ui/toast.js";
import { methodById } from "../../domain/brew-methods.js";
import { SHARED_MAX, packShare, shareContent } from "../../domain/share.js";
import { brewsOf, state } from "../../data/state.js";

/* Links made in a copy of the app that runs inside another page (a preview) point to the published app. */
const PUBLISHED = "https://japsr.github.io/beanbook/";
const framed = window.self !== window.top || !/^https?:$/.test(location.protocol);
const appAddress = () => framed ? PUBLISHED : location.origin + location.pathname;

const LONG_LINK = 4000;   // from here on some chat apps cut a link off

let sharing = null;       // { coffee, brew, link, title }
let shareRun = 0;

const shareTick = (name, label, hint, on, value = "1") => `<label class="tick share-tick"><input type="checkbox" name="${name}" value="${value}" ${on ? "checked" : ""}><span>${label}${hint ? `<small>${hint}</small>` : ""}</span></label>`;

/* brew: share this preparation; without it, share the coffee. */
export function openShare(coffee, brew) {
  if (!coffee) {
    return;
  }
  sharing = { coffee, brew, link: "", title: "" };
  const bs = brew ? [brew] : brewsOf(coffee.id), name = esc(coffee.name);
  const label = b => esc(`${methodById(b.method).name} · ${fmtDay(b.date)}`) + (b.rating != null ? ` · ${fmtRate(b.rating)}` : "");
  const tasted = bs.some(b => b.rating != null || b.flavors.length), noted = coffee.notes || bs.some(b => b.notes);
  openSheet(`${sheetHeader(brew ? "Share preparation" : "Share coffee")}<form id="share-form" novalidate><div class="sheet-body">
    ${brew ? `<p class="share-what"><b>${label(brew)}</b><span>${esc(recipe(brew))}</span></p>${shareTick("with-coffee", "Include the coffee", name, true)}`
      : `<p class="share-what"><b>${name}</b><span>${esc([coffee.roaster, coffee.origin].filter(Boolean).join(" · "))}</span></p>
    ${bs.length ? `<div class="f"><span class="lbl">Preparations to include</span><div class="share-list">${bs.map(b => shareTick("with-brew", label(b), esc(recipe(b)), false, b.id)).join("")}</div></div>` : ""}`}
    ${tasted || noted ? `<div class="f"><span class="lbl">Also send</span><div class="share-list">${tasted ? shareTick("taste", "My rating and tasting notes", "", true) : ""}${noted ? shareTick("notes", "My own notes", "", false) : ""}</div></div>` : ""}
    <p class="hint">Price, purchase date and photos are never included. Anyone who has the link can read what is in it, and it can't be taken back.</p>
    <div class="f"><label for="share-link">Link</label><input id="share-link" type="text" readonly></div>
    <p class="hint" id="share-long" hidden>This is a long link, which some chat apps cut off. Leaving out notes or preparations makes it shorter.</p>
  </div><div class="sheet-foot"><button class="btn${canSend() ? "" : " primary"}" type="button" data-act="share-copy" disabled>${icon("link", 20)}Copy link</button>${canSend() ? `<button class="btn primary" type="button" data-act="share-send" disabled>${icon("share", 20)}Send</button>` : ""}</div></form>`);
  shareChanged();
}

const canSend = () => !framed && typeof navigator.share === "function";

export async function shareChanged() {
  const f = $("#share-form"), run = ++shareRun;
  if (!f || !sharing) {
    return;
  }
  const fd = new FormData(f), { coffee, brew } = sharing, btns = f.querySelectorAll(".sheet-foot .btn");
  const picked = fd.getAll("with-brew").map(id => state.brews[id]).filter(Boolean), list = brew ? [brew] : picked.slice(0, SHARED_MAX);
  f.querySelectorAll("[name=with-brew]:not(:checked)").forEach(x => { x.disabled = picked.length >= SHARED_MAX; });
  btns.forEach(b => { b.disabled = true; });
  const withCoffee = !brew || fd.has("with-coffee");
  const hash = await packShare(shareContent(withCoffee ? coffee : null, list, { taste: fd.has("taste"), notes: fd.has("notes") }));
  if (run !== shareRun || !f.isConnected) {
    return;   // changed again, or closed, in the meantime
  }
  sharing.link = appAddress() + "#" + hash;
  sharing.title = withCoffee ? [coffee.name, coffee.roaster].filter(Boolean).join(", ") : `${methodById(brew.method).name} recipe`;
  $("#share-link").value = sharing.link;
  $("#share-long").hidden = sharing.link.length < LONG_LINK;
  btns.forEach(b => { b.disabled = false; });
}

export async function copyText(text, field) {
  try {
    await navigator.clipboard.writeText(text);
    toast("Link copied");
  } catch (e) {
    if (field) {
      field.focus();
      field.select();
    }
    toast("Copying is blocked here. Select the link and copy it yourself.");
  }
}

export const copyShare = () => sharing && sharing.link && copyText(sharing.link, $("#share-link"));

export async function sendShare() {
  if (!sharing || !sharing.link) {
    return;
  }
  try {
    await navigator.share({ title: sharing.title, text: `${sharing.title} · shared from Beanbook`, url: sharing.link });
  } catch (e) {
    if (e && e.name !== "AbortError") {   // AbortError: the user closed the share menu
      copyShare();
    }
  }
}
