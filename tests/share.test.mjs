/**
 * Sharing by link: what is sent, what the other person gets, and links that are damaged or made to do harm.
 * Every context below is another person: they have separate storage. Run `node scripts/build.mjs` first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateRawSync, inflateRawSync } from "node:zlib";

const html = await readFile(new URL("../dist/index.html", import.meta.url));
const server = createServer((q, r) => r.writeHead(200, { "Content-Type": "text/html" }).end(html));
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
test.after(async () => { await browser.close(); server.close(); });

const seed = JSON.parse(await readFile(new URL("compat/seed.json", import.meta.url), "utf8"));
const samples = JSON.parse(await readFile(new URL("compat/share-links.json", import.meta.url), "utf8")).links;
const linkTo = o => url + "#share-z" + deflateRawSync(JSON.stringify(o)).toString("base64url") + "e";
const inside = link => JSON.parse(inflateRawSync(Buffer.from(/#share-z(.+)e$/.exec(link)[1], "base64url")));

async function person(at = url, data) {
  const page = await (await browser.newContext({ reducedMotion: "reduce", acceptDownloads: true })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(data ? url : at);
  await page.waitForSelector(".card");
  if (data) {
    const f = join(tmpdir(), `beanbook-share-${Math.random()}.json`);
    await writeFile(f, JSON.stringify(data));
    await page.click("[data-act=tab][data-id=data]");
    await page.setInputFiles("#import-file", f);
    await page.click("[data-act=import-merge]");
    await page.waitForSelector(".card");
    if (at !== url) await page.evaluate(h => { location.hash = h; }, new URL(at).hash);
  }
  return { page, errors };
}
const exported = async page => {
  if (await page.$(".sheet [data-act=close-sheet]")) await page.click(".sheet [data-act=close-sheet]");
  await page.click("[data-act=tab][data-id=data]");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=export]")]);
  return JSON.parse(await readFile(await dl.path(), "utf8"));
};
const goTo = (page, h) => page.evaluate(x => { location.hash = x; }, h);
const linkOf = async page => {
  await page.waitForSelector("[data-act=share-copy]:enabled");
  return page.inputValue("#share-link");
};
const own = { format: "beanbook", version: 1, brews: [], coffees: [{ id: "cmine0000001", name: "My Bean", roaster: "Me" }] };

test("coffee with preparations: only what was picked is sent, and it arrives as recipes", async () => {
  const a = await person(url, seed);
  await goTo(a.page, "coffee-cfull0000001");
  await a.page.click("[data-act=share-coffee]");
  let sent = inside(await linkOf(a.page));
  assert.equal(sent.c.name, "Kiambu AA");
  for (const k of ["price", "bought", "weight", "finished", "photoId", "id", "createdAt", "notes", "recipes", "roastDate"]) assert.ok(!(k in sent.c), k + " stays private");
  assert.ok(!sent.b, "no preparations unless ticked");

  const n = await a.page.locator("[name=with-brew]").count();
  for (let i = 0; i < n; i++) await a.page.locator(".share-tick:has([name=with-brew])").nth(i).click();
  sent = inside(await linkOf(a.page));
  assert.equal(sent.b.length, n);
  for (const b of sent.b) for (const k of ["notes", "date", "coffeeId", "id", "photoId", "morePhotoIds"]) assert.ok(!(k in b), k + " stays private");
  await a.page.click(".share-tick:has([name=taste])");
  sent = inside(await linkOf(a.page));
  assert.ok(sent.b.every(b => !("rating" in b) && !("flavors" in b)));
  await a.page.click(".share-tick:has([name=taste])");
  await a.page.click(".share-tick:has([name=notes])");
  const link = await linkOf(a.page);
  assert.ok(inside(link).c.notes);

  // a new user opens the link
  const b = await person(link);
  await b.page.waitForSelector(".sheet .recipe");
  assert.equal(await b.page.evaluate(() => location.hash), "#coffees", "the link is out of the address");
  assert.equal(await b.page.locator(".tag.demo").count(), 3, "nothing is saved yet");
  await b.page.click("[data-act=received-new]");
  await b.page.waitForSelector(".cover h1:has-text('Kiambu AA')");
  if (await b.page.$(".sheet .won")) await b.page.click(".sheet [data-act=close-sheet]");
  assert.equal(await b.page.locator("#view .recipe").count(), n);
  assert.equal(await b.page.locator(".preps .card").count(), 0, "recipes are not preparations");
  let data = await exported(b.page);
  assert.equal(data.brews.length, 0);
  assert.equal(data.coffees.length, 1);
  assert.notEqual(data.coffees[0].id, "cfull0000001");
  assert.ok(!Object.keys(data.badges).includes("topcup"));
  assert.ok(data.coffees[0].recipes.every(r => r.id && !seed.brews.some(x => x.id === r.id)));

  // survives a reload; brewing it fills in the form but not the rating
  await b.page.reload();
  await b.page.waitForSelector("#tabs button");
  await goTo(b.page, "coffee-" + data.coffees[0].id);
  const rec = data.coffees[0].recipes.find(r => r.method === "v60");
  const card = b.page.locator(`.recipe:has([data-act=brew-recipe][data-id="${rec.id}"])`);
  await card.locator("summary").click();
  await card.locator("[data-act=brew-recipe]").click();
  assert.equal(await b.page.inputValue("#b-grind"), "Comandante 24");
  assert.equal(await b.page.inputValue("#b-rating"), "0");
  assert.equal(await b.page.inputValue("#b-notes"), "");
  assert.equal(await b.page.locator("#stage-list .stage").count(), rec.stages.length);
  await b.page.click("#brew-form button[type=submit]");
  await b.page.waitForSelector("#brew-form", { state: "detached" });
  data = await exported(b.page);
  assert.equal(data.brews.length, 1);
  assert.equal(data.coffees[0].recipes.length, n, "the recipe stays");

  // editing the coffee keeps the recipes; removing one works
  await goTo(b.page, "coffee-" + data.coffees[0].id);
  await b.page.click("[data-act=edit-coffee]");
  await b.page.click("#coffee-form button[type=submit]");
  await b.page.waitForSelector("#coffee-form", { state: "detached" });
  await card.locator("summary").click();
  await card.locator("[data-act=ask-del-recipe]").click();
  await b.page.click("[data-act=del-recipe]");
  assert.equal(await b.page.locator("#view .recipe").count(), n - 1);

  // the sender opens the same link: recipes go onto the coffee they have, which stays as it was
  await a.page.click(".sheet [data-act=close-sheet]");
  await goTo(a.page, new URL(link).hash);
  await a.page.click("[data-act=received-merge]");
  let back = await exported(a.page);
  assert.equal(back.coffees.length, seed.coffees.length);
  assert.equal(back.coffees.find(c => c.id === "cfull0000001").price, 17.5);
  await goTo(a.page, new URL(link).hash);
  await a.page.click("[data-act=received-merge]");
  back = await exported(a.page);
  assert.equal(back.coffees.find(c => c.id === "cfull0000001").recipes.length, n, "the same recipe is not added twice");
  assert.deepEqual([...a.errors, ...b.errors], []);
});

test("a preparation: with or without its coffee, pasted in the app, kept on a coffee of your own", async () => {
  const a = await person(url, seed);
  await goTo(a.page, "brew-bv6000000001");
  await a.page.click("[data-act=share-brew]");
  assert.equal(inside(await linkOf(a.page)).c.name, "Kiambu AA");
  await a.page.click(".share-tick:has([name=with-coffee])");
  const link = await linkOf(a.page);
  assert.ok(!inside(link).c);

  const b = await person(url, own);
  await b.page.click("[data-act=tab][data-id=data]");
  await b.page.click("[data-act=add-from-link]");
  await b.page.fill("#paste-link", "nothing here");
  await b.page.click("[data-act=paste-open]");
  assert.ok(await b.page.$("#paste-link"), "stays open when there is no link");
  await b.page.fill("#paste-link", `Try this one!\n${link}\nGreetings`);
  await b.page.click("[data-act=paste-open]");
  await b.page.click("[data-act=received-pick]");
  await b.page.click("[data-act=received-for]");
  assert.equal(await b.page.inputValue("#b-grind"), "Comandante 24");
  await b.page.click(".sheet [data-act=close-sheet]");
  const data = await exported(b.page);
  assert.equal(data.brews.length, 0);
  assert.equal(data.coffees[0].recipes.length, 1, "kept even when the form is closed");

  // someone without coffees adds the bag first; cancelling that does not leak the recipe into a later coffee
  const c = await person(link);
  await c.page.click("[data-act=received-pick]");
  await c.page.click("[data-act=received-for-new]");
  await c.page.fill("#c-name", "Fresh Bag");
  await c.page.click("#coffee-form button[type=submit]");
  await c.page.waitForSelector("#view .recipe");
  const d = await person(link);
  await d.page.click("[data-act=received-pick]");
  await d.page.click("[data-act=received-for-new]");
  await d.page.click(".sheet [data-act=close-sheet]");
  if (await d.page.$("[data-act=discard-yes]")) await d.page.click("[data-act=discard-yes]");
  await d.page.click("#fab");
  await d.page.fill("#c-name", "Other Bag");
  await d.page.click("#coffee-form button[type=submit]");
  await d.page.waitForSelector(".cover h1");
  assert.equal(await d.page.locator("#view .recipe").count(), 0);
  assert.deepEqual([...a.errors, ...b.errors, ...c.errors, ...d.errors], []);
});

test("custom brew methods travel along and are matched by name", async () => {
  const o = { v: 1, b: [{ method: "xkalitawave1", dose: 20, water: 320 }], m: [{ id: "xkalitawave1", name: "Kalita Wave", c: "#1E88E5", pour: true }] };
  const a = await person(linkTo(o), own);
  assert.match(await a.page.textContent(".sheet .recipe"), /Kalita Wave/);
  await a.page.click("[data-act=received-pick]");
  await a.page.click("[data-act=received-for]");
  let data = await exported(a.page);
  assert.equal(data.methods.length, 1);
  assert.equal(data.coffees[0].recipes[0].method, data.methods[0].id);

  // own method with the same name is used; an id that is taken by another method gets a new one
  const b = await person(linkTo(o), { ...own, methods: [{ id: "xmykalita001", name: "kalita wave" }, { id: "xkalitawave1", name: "Siphon" }] });
  await b.page.click("[data-act=received-pick]");
  await b.page.click("[data-act=received-for]");
  data = await exported(b.page);
  assert.equal(data.methods.length, 2);
  assert.equal(data.coffees[0].recipes[0].method, "xmykalita001");
  const c = await person(linkTo(o), { ...own, methods: [{ id: "xkalitawave1", name: "Siphon" }] });
  await c.page.click("[data-act=received-pick]");
  await c.page.click("[data-act=received-for]");
  data = await exported(c.page);
  assert.equal(data.methods.find(m => m.id === "xkalitawave1").name, "Siphon");
  assert.equal(data.methods.find(m => m.id === data.coffees[0].recipes[0].method).name, "Kalita Wave");
  assert.deepEqual([...a.errors, ...b.errors, ...c.errors], []);
});

test("damaged, oversized and hostile links do no harm", async () => {
  const good = linkTo({ v: 1, c: { name: "Good Bean", notes: "x".repeat(40) + Math.random() } });
  const bomb = { v: 1, c: { name: "Bomb", notes: "0".repeat(30e6) } };
  for (const bad of [good.slice(0, -12), good.slice(0, -12) + "e", url + "#share-zAAAAe", url + "#share-je", linkTo(bomb), linkTo({ v: 1 }), linkTo(null), linkTo([1]), linkTo({ v: 1, c: { name: 5 }, b: "no" })]) {
    const { page, errors } = await person(bad);
    await page.waitForSelector(".sheet-head h2:has-text(\"This link doesn't work\")");
    assert.deepEqual(errors, []);
    await page.context().close();
  }
  const x = `"><img src=x onerror="window.hit=1"><script>window.hit=1</script>`;
  const evil = {
    v: 1, c: { name: x, roaster: x, origin: x, process: x, roast: x, region: x, notes: x + " [a](javascript:window.hit=1)", id: "cmine0000001", price: 1, photoId: x, recipes: [{ method: x }] },
    b: [{ id: x, method: x, dose: x, grind: x, time: x, flavors: [x, {}], notes: x, stages: [{ t: x, note: x, valve: x }, null], extra: { [x]: x }, rating: 99 }, null, 7], m: [{ id: x, name: x, c: x }, null]
  };
  const { page, errors } = await person(linkTo(evil), own);
  await page.waitForSelector(".sheet .recipe");
  await page.click(".sheet .recipe summary");
  await page.click("[data-act=received-new]");
  await page.waitForSelector("#view .recipe");
  await page.click("#view .recipe summary");
  await page.click("#view [data-act=brew-recipe]");
  await page.waitForSelector("#brew-form");
  assert.equal(await page.evaluate(() => window.hit), undefined);
  assert.equal(await page.locator("img[src=x], a[href^=javascript]").count(), 0);
  const data = await exported(page);
  assert.equal(data.coffees.find(c => c.id === "cmine0000001").name, "My Bean", "nothing of mine is replaced");
  assert.equal(data.coffees.length, 2);
  assert.deepEqual(errors, []);
});

test("a link that arrives while a form has unsaved changes asks first", async () => {
  const { page, errors } = await person(url, own);
  await page.click("#fab");
  await page.fill("#c-name", "Half typed");
  await goTo(page, new URL(linkTo({ v: 1, c: { name: "Shared Bean" } })).hash);
  await page.click("[data-act=discard-yes]");
  await page.waitForSelector(".sheet .card:has-text('Shared Bean')");
  assert.deepEqual(errors, []);
});

for (const s of samples) {
  test(`a ${s.kind} link made by release ${s.release} still opens`, async () => {
    const { page, errors } = await person(url + new URL(s.link).hash);
    await page.click("[data-act=received-new]");
    await page.waitForSelector(".cover h1:has-text('Kiambu AA')");
    const { coffees: [c], methods } = await exported(page);
    assert.deepEqual([c.roaster, c.origin, c.process, c.roast, c.region, c.producer, c.variety, c.altitude, c.roastFor, c.roasterNotes, c.notes],
      ["Friedhats", "Kenya", "Washed + Decaf", "medium-light", "Kiambu", "Gethumbwini", "SL28", 1750, "filter", "Blackcurrant ☕", "**Bright**, even after a month."]);
    const [r, k] = c.recipes;
    assert.deepEqual([r.method, r.dose, r.water, r.temp, r.time, r.grind, r.rating, r.flavors, r.notes], ["switch", 15, 250, 93, "3:10", "22 clicks", 4.5, ["Blueberry", "Juicy"], "Open the valve slowly."]);
    assert.deepEqual(r.stages, [{ t: "0:00", g: 45, note: "Bloom", dur: "0:30", valve: "closed" }, { t: "0:45", g: 250, note: "", valve: "open" }]);
    assert.equal(methods.find(m => m.id === k.method).name, "Kalita Wave");
    assert.deepEqual(errors, []);
  });
}
