/**
 * End-to-end smoke test of the built app (dist/index.html) in headless Chromium.
 * Run with `npm test` (builds first). Needs the playwright dev dependency:
 *   npm install && npx playwright install chromium
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

const html = await readFile(new URL("../dist/index.html", import.meta.url));
const server = createServer((req, res) => res.writeHead(200, { "Content-Type": "text/html" }).end(html));
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
test.after(async () => { await browser.close(); server.close(); });

test("add a coffee and a preparation, export, reload and import", async () => {
  const page = await (await browser.newContext({ acceptDownloads: true, reducedMotion: "reduce" })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));

  await page.goto(url);
  await page.waitForSelector(".card");
  assert.equal(await page.locator(".tag.demo").count(), 3, "example coffees are shown on first run");

  // new coffee
  await page.click("#fab");
  await page.fill("#c-name", "Test Bean");
  await page.fill("#c-roaster", "Roastery X");
  await page.locator("#c-roast").fill("4");
  await page.click("#coffee-form button[type=submit]");
  await page.waitForSelector(".cover h1:has-text('Test Bean')");
  if (await page.$(".sheet .won")) await page.click(".sheet [data-act=close-sheet]");

  // new preparation with advanced options
  await page.click("#fab");
  await page.click("label:has(#m-v60)");
  await page.click("label:has(#adv-toggle)");
  await page.click("[data-act=stage-preset]");
  // brew timer: pausing fills in the brew time; Pour replaces the template stages with the pours made
  await page.click("#bt-toggle");
  await page.waitForTimeout(1100);
  await page.click("#bt-pour");
  await page.click("#bt-toggle");
  assert.match(await page.inputValue("#b-time"), /^0:0[1-2]$/);
  assert.equal(await page.locator("#stage-list .stage").count(), 1);
  assert.match(await page.inputValue("#stage-list .stage:first-child [name=st-t]"), /^0:0[1-2]$/);
  await page.locator("#b-rating").fill("4.25");
  await page.click("#brew-form button[type=submit]");
  await page.waitForSelector(".preps .card");
  if (await page.$(".sheet .won")) await page.click(".sheet [data-act=close-sheet]");
  assert.match(await page.textContent(".preps .card"), /4\.25/);

  // export
  await page.click("[data-act=tab][data-id=data]");
  const [download] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=export]")]);
  const file = join(tmpdir(), download.suggestedFilename());
  await download.saveAs(file);
  const data = JSON.parse(await readFile(file, "utf8"));
  assert.equal(data.format, "beanbook");
  assert.equal(data.coffees.length, 1);
  assert.equal(data.brews[0].stages.length, 1);
  assert.match(download.suggestedFilename(), /^beanbook-\d{4}-\d\d-\d\d-\d{4}\.json$/);

  // data survives a reload
  await page.reload();
  await page.click("[data-act=tab][data-id=coffees]");
  await page.waitForSelector(".card:has-text('Test Bean')");

  // import merges the file back in
  await page.click("[data-act=tab][data-id=data]");
  await page.setInputFiles("#import-file", file);
  await page.click("[data-act=import-merge]");
  await page.waitForSelector(".card:has-text('Test Bean')");

  assert.deepEqual(errors, []);
});

test("process: a mix, an own process, and editing keeps both", async () => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url + "#coffees");
  await page.click("#fab");
  await page.fill("#c-name", "Mixed Bean");
  const shown = () => page.innerText("#c-process"), pick = p => page.click(`#process-opts label:has([value="${p}"])`);
  assert.equal(await shown(), "Not sure");
  await page.click("#c-process");
  await pick("Decaf");
  await pick("Natural");
  assert.equal(await shown(), "Natural + Decaf");
  await page.click("#new-process-btn");
  await page.fill("#new-process-name", "Koji");
  await page.press("#new-process-name", "Enter");
  assert.equal(await shown(), "Natural + Decaf + Koji");
  await page.click("#coffee-form button[type=submit]");
  if (await page.$(".sheet .won")) await page.click(".sheet [data-act=close-sheet]");
  assert.match(await page.textContent(".facts"), /Natural \+ Decaf \+ Koji/);
  await page.click("[data-act=edit-coffee]");
  assert.equal(await shown(), "Natural + Decaf + Koji");
  await page.click("#c-process");
  assert.equal(await page.locator("#process-opts input:checked").count(), 3);
  await pick("Natural");
  await page.click("#new-process-btn");
  await page.fill("#new-process-name", "washed");   // typed without pressing Add: picks the standard one
  await page.click("#coffee-form button[type=submit]");
  await page.waitForSelector("#coffee-form", { state: "detached" });
  assert.match(await page.textContent(".facts"), /Decaf \+ Koji \+ Washed/);
  assert.deepEqual(errors, []);
});

test("times: the colon key on a phone, typed colons and digits only", async () => {
  const page = await (await browser.newContext({ reducedMotion: "reduce", hasTouch: true, isMobile: true, viewport: { width: 360, height: 740 } })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url);
  await page.tap("#fab");
  await page.fill("#c-name", "Time Bean");
  await page.fill("#c-roaster", "R");
  await page.click("#coffee-form button[type=submit]");
  await page.waitForSelector(".cover h1");
  if (await page.$(".sheet .won")) await page.click(".sheet [data-act=close-sheet]");
  await page.tap("#fab");
  await page.tap("label:has(#m-switch)");
  if (!(await page.isChecked("#adv-toggle"))) await page.tap("label:has(#adv-toggle)");
  await page.tap("[data-act=stage-add]");

  for (const sel of ["#b-time", "#stage-list .stage:last-child [name=st-t]", "#stage-list .stage:last-child [name=st-d]"]) {
    const key = page.locator(sel).locator("xpath=../button");
    assert.equal(await key.isVisible(), false, "no key until the field is used");
    // "|" taps the colon key, everything else is typed
    for (const [typed, want] of [["2|30", "2:30"], ["10|00", "10:00"], ["2|", "2:00"], ["|45", "0:45"], ["2||05", "2:05"], ["2:30", "2:30"], ["230", "2:30"], ["1000", "10:00"], ["12345", "1:23:45"], ["1|02|03", "1:02:03"], ["90", "1:30"]]) {
      await page.fill(sel, "");
      await page.tap(sel);
      for (const c of typed) {
        if (c === "|") await key.tap(); else await page.keyboard.type(c);
        assert.equal(await page.$eval(sel, el => el === document.activeElement), true, "the field keeps the focus");
      }
      await page.$eval(sel, el => el.blur());
      assert.equal(await page.inputValue(sel), want, `${sel}: ${typed}`);
    }
  }
  // Enter saves without leaving the field: the time is still tidied
  await page.fill("#b-time", "");
  await page.tap("#b-time");
  await page.keyboard.type("3:");
  await page.keyboard.press("Enter");
  await page.waitForSelector("#brew-form", { state: "detached" });
  assert.match(await page.textContent("body"), /3:00/);
  assert.deepEqual(errors, []);
});

test("Hario Switch: stage durations, retired options kept, old custom Switch folded in, What's new after an update", async () => {
  const page = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector(".card");
  assert.equal(await page.locator(".news").count(), 0, "no What's new for a new user");

  // an export from before the Switch was built in, with a custom "Hario Switch" method
  const old = {
    format: "beanbook", version: 1, methods: [{ id: "xswitch0001", name: "Hario Switch", c: "#C2187A", pour: true }],
    coffees: [{ id: "c1", name: "Switch Bean", roaster: "R", form: "beans" }],
    brews: [{ id: "b1", coffeeId: "c1", method: "xswitch0001", date: "2026-12-01T08:00", dose: 15, water: 240, stages: [{ t: "0:00", g: 50, note: "bloom" }] }]
  };
  const file = join(tmpdir(), "beanbook-old-switch.json");
  await writeFile(file, JSON.stringify(old));
  await page.click("[data-act=tab][data-id=data]");
  await page.setInputFiles("#import-file", file);
  await page.click("[data-act=import-merge]");
  await page.click(".card:has-text('Switch Bean')");
  await page.click(".preps .card");
  assert.match(await page.textContent(".card .t"), /^Hario Switch$/);
  assert.match(await page.textContent("main, body"), /bloom/);

  // Switch options entered with 1.4 or 1.5: shown, kept on editing, not offered or copied to a new preparation
  old.coffees = [{ id: "cswitch00001", name: "Options Bean", roaster: "R", form: "beans" }];
  old.brews = [{ id: "bswitch00001", coffeeId: "cswitch00001", method: "switch", date: "2026-12-14T08:00", dose: 15, water: 240, extra: { infMl: 140, infTime: "2:30", pourMl: 100, order: "Pour-over" } }];
  old.methods = [];
  await writeFile(file, JSON.stringify(old));
  await page.click("[data-act=open]");
  await page.evaluate(() => { location.hash = "data"; });
  await page.setInputFiles("#import-file", file);
  await page.click("[data-act=import-merge]");
  await page.evaluate(() => { location.hash = "brew-bswitch00001"; });
  const kept = ["Pour-over, valve open (ml)100", "Infusion, valve closed (ml)140", "Infusion time2:30", "Which comes firstPour-over"];
  const shown = async () => { await page.waitForSelector(".big-score"); return page.textContent("#view"); };
  for (const s of kept) assert.ok((await shown()).includes(s), s);
  await page.click("[data-act=edit-brew]");
  assert.equal(await page.locator("#opt-items, [name^=ex-]").count(), 0, "no Switch options in the form");
  if (!(await page.isChecked("#adv-toggle"))) await page.click("label:has(#adv-toggle)");
  await page.click("[data-act=stage-add]");
  const st = page.locator("#stage-list .stage >> nth=0");
  await st.locator("[name=st-t]").fill("0:45");
  await st.locator("[name=st-d]").fill("2:00");
  await st.locator("[name=st-g]").fill("240");
  await st.locator("label:has([value=closed])").click();
  await st.locator("[name=st-n]").fill("infusion");
  const line = async l => (await l.innerText()).split(/\s*\n\s*/).filter(Boolean).join("|");
  assert.equal(await line(st.locator(".stage-line")), "0:45|2:00|240 g|Closed|infusion", "the line follows the fields");
  // one stage is open at a time; a new one opens ready to type
  await page.click("[data-act=stage-add]");
  assert.deepEqual(await page.$$eval("#stage-list .stage", l => l.map(d => d.open)), [false, true]);
  await page.click("#stage-list .stage:last-child [data-act=stage-del]");
  await page.click("[data-key=stages] > summary");
  assert.equal(await page.$eval("[data-key=stages]", d => d.open), false, "sections can be collapsed");
  await page.click("#brew-form button[type=submit]");
  await page.waitForSelector("#brew-form", { state: "detached" });
  for (const s of kept) assert.ok((await shown()).includes(s), s);
  const saved = page.locator("#view .stage-line:not(.stage-head)");
  assert.equal(await line(saved), "0:45|2:00|240 g|Closed|infusion");

  // brewing it again copies the stages with their duration, not the retired options
  await page.click("[data-act=again]");
  assert.equal(await page.$eval("[data-key=stages]", d => d.open), false, "collapsed section remembered");
  assert.equal(await page.inputValue("[name=st-d]"), "2:00");
  // switching method keeps the stage rows
  await page.click("label:has(#m-v60)");
  assert.equal(await page.inputValue("[name=st-d]"), "2:00");
  await page.click("label:has(#m-switch)");
  await page.click("#brew-form button[type=submit]");
  if (await page.$(".sheet .won")) await page.click(".sheet [data-act=close-sheet]");
  await page.click(".preps .card >> nth=0");
  await shown();
  assert.equal(await line(saved), "0:45|2:00|240 g|Closed|infusion", "the valve survives trying another method");
  assert.ok(!/valve (open|closed)/.test(await shown()), "retired options are not copied");

  // advanced options can be dragged (mouse: the grip drags at once), live, and the order is remembered
  await page.click("[data-act=again]");
  await page.click("label:has(#m-espresso)");
  const keys = () => page.$$eval("#adv-items .sortable[data-key]", l => l.map(e => e.dataset.key));
  assert.deepEqual(await keys(), ["options", "preinf", "bar"]);
  await page.locator("#adv-items").evaluate(el => el.scrollIntoView({ block: "center" }));
  const g = await page.locator("[data-key=bar] .grip").boundingBox(), top = await page.locator("[data-key=preinf]").boundingBox();
  await page.mouse.move(g.x + 9, g.y + 20);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(g.x + 9, g.y + 20 + (top.y + 5 - g.y - 20) * i / 10);
  assert.deepEqual(await keys(), ["options", "bar", "preinf"], "the list reorders while dragging");
  await page.mouse.up();
  await page.click("#brew-form button[type=submit]");
  if (await page.$(".sheet .won")) await page.click(".sheet [data-act=close-sheet]");
  await page.click("#fab");
  await page.click("label:has(#m-espresso)");
  assert.deepEqual(await keys(), ["options", "bar", "preinf"], "order remembered");
  await page.click(".sheet [data-act=close-sheet]");

  // an older version was seen last: What's new lists what came after it, once
  await page.evaluate(() => new Promise(res => {
    const r = indexedDB.open("beanbook", 1);
    r.onsuccess = () => {
      const st = r.result.transaction("kv", "readwrite").objectStore("kv"), g = st.get("meta");
      g.onsuccess = () => { st.put({ ...g.result, seenVersion: "1.2" }, "meta").onsuccess = res; };
    };
  }));
  await page.reload();
  await page.waitForSelector(".news");
  const news = await page.textContent(".news");
  assert.match(news, /Version 1\.4/);
  assert.match(news, /Version 1\.3/);
  assert.doesNotMatch(news, /Version 1\.2/);
  await page.click(".sheet [data-act=close-sheet]");
  await page.reload();
  await page.waitForSelector(".card");
  assert.equal(await page.locator(".news").count(), 0, "shown only once");

  assert.deepEqual(errors, []);
});
