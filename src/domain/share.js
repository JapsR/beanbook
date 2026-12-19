/**
 * Share links: a coffee, one or more preparations (as recipes), or both, packed into the part of a web
 * address after the "#". Browsers do not send that part to the server.
 *
 * Link data:  share-<kind><data>e
 *   kind  z = compressed (raw deflate), j = plain, for browsers that cannot compress
 *   data  base64url of { v: SCHEMA, c?: coffee, b?: [preparations], m?: [custom methods they use] }
 *   e     fixed last character: chat apps tend to leave a trailing "-" or "_" out of a link
 *
 * Only the fields listed here are ever sent, so a field added to the app later stays private until it is
 * added to one of these lists. Links people sent must keep working: never change the format of an existing kind.
 */
import { newId } from "../core/ids.js";
import { methodById, customs, isSwitchName, normMethod } from "./brew-methods.js";
import { normCoffee, normRecipe } from "./records.js";
import { SCHEMA, upgrade } from "./schema.js";
import { str } from "../core/validate.js";

const COFFEE_FIELDS = ["name", "roaster", "origin", "process", "roast", "region", "producer", "variety", "altitude", "roastFor", "roasterNotes"];
const RECIPE_FIELDS = ["method", "dose", "water", "temp", "time", "grind", "stages", "extra"];
const TASTE_FIELDS = ["rating", "flavors"];

const MAX_LINK = 300000;       // characters of link data that are looked at
const MAX_UNPACKED = 1000000;  // bytes a link may unpack to
export const SHARED_MAX = 10;  // preparations in one link

const SHARE_RE = /(?:^|#)share-([zj][A-Za-z0-9_-]+)/;

/* The share data in a web address, a hash or a pasted message; "" when there is none. */
export const shareDataIn = text => (SHARE_RE.exec(String(text || "").slice(0, MAX_LINK * 2).trim()) || [])[1] || "";

const isEmpty = v => v == null || v === "" || (typeof v === "object" && !Object.keys(v).length);
const pickFields = (o, fields) => Object.fromEntries(fields.filter(k => !isEmpty(o[k])).map(k => [k, o[k]]));

/* What goes into a link. opt.taste: rating and tasting notes; opt.notes: the user's own notes. */
export function shareContent(coffee, list, opt) {
  const fields = [...RECIPE_FIELDS, ...(opt.taste ? TASTE_FIELDS : []), ...(opt.notes ? ["notes"] : [])];
  const b = list.slice(0, SHARED_MAX).map(x => pickFields(x, fields)), used = new Set(b.map(x => x.method));
  const m = customs().filter(x => used.has(x.id)).map(({ id, name, c, pour, timer }) => ({ id, name, c, pour, timer }));
  return {
    v: SCHEMA, ...(coffee ? { c: pickFields(coffee, [...COFFEE_FIELDS, ...(opt.notes ? ["notes"] : [])]) } : {}), ...(b.length ? { b } : {}), ...(m.length ? { m } : {})
  };
}

const toBase64url = bytes => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), ch => ch.charCodeAt(0));

/* Runs bytes through a (de)compression stream; gives up past `max` bytes, so a small link cannot fill the memory. */
async function throughStream(bytes, stream, max) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    size += value.length;
    if (size > max) {
      reader.cancel().catch(() => { });
      throw new Error("too large");
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}

/* The part of the address after "#". */
export async function packShare(content) {
  const bytes = new TextEncoder().encode(JSON.stringify(content));
  if (typeof CompressionStream === "undefined") {
    return "share-j" + toBase64url(bytes) + "e";
  }
  return "share-z" + toBase64url(await throughStream(bytes, new CompressionStream("deflate-raw"), Infinity)) + "e";
}

/**
 * Reads share data back. Nothing in it is trusted: all of it goes through the same normalisers as the user's
 * own data. Returns { coffee, recipes, methods, newer } with new ids, or null when the link is damaged.
 * methods: custom methods the recipes need and this user does not have yet.
 */
export async function unpackShare(data) {
  let o;
  try {
    if (data.length > MAX_LINK || !data.endsWith("e")) {
      return null;
    }
    const raw = fromBase64url(data.slice(1, -1));
    const bytes = data[0] === "z" ? await throughStream(raw, new DecompressionStream("deflate-raw"), MAX_UNPACKED) : raw;
    o = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch (e) {
    return null;
  }
  if (!o || typeof o !== "object") {
    return null;
  }
  const from = Math.max(1, Number(o.v) || 1), methods = [], ids = {};
  (Array.isArray(o.m) ? o.m : []).slice(0, SHARED_MAX).forEach(x => {
    const m = normMethod(x), same = y => y.name.toLowerCase() === m.name.toLowerCase();
    if (!m.name) {
      return;
    }
    const mine = isSwitchName(m.name) ? methodById("switch") : customs().find(same) || methods.find(same);
    if (mine) {
      ids[x.id] = mine.id;
      return;
    }
    if (customs().some(y => y.id === m.id)) {
      m.id = "x" + newId();   // the id is taken by another method here
    }
    ids[x.id] = m.id;
    methods.push(m);
  });
  const recipes = (Array.isArray(o.b) ? o.b : []).slice(0, SHARED_MAX).filter(b => b && typeof b === "object").map(b => {
    const r = pickFields(upgrade("brew", b, from), [...RECIPE_FIELDS, ...TASTE_FIELDS, "notes"]);
    return normRecipe({ ...r, method: Object.hasOwn(ids, r.method) ? ids[r.method] : r.method });
  });
  const c = o.c && typeof o.c === "object" && str(o.c.name) ? pickFields(upgrade("coffee", o.c, from), [...COFFEE_FIELDS, "notes"]) : null;
  if (!c && !recipes.length) {
    return null;
  }
  return { coffee: c && normCoffee(c), recipes, methods: methods.filter(m => recipes.some(r => r.method === m.id)), newer: from > SCHEMA };
}
