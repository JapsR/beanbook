/**
 * Backwards compatibility: data entered with any earlier release must load in this one.
 * For every snapshot in tests/compat/release-*.json (see scripts/compat-snapshot.mjs) it checks both routes:
 *   1. the documents that release stored in the browser, opened by this build (what happens on updating);
 *   2. that release's export file, imported into this build.
 * Each time this build's export must hold every record of the old one, with every field equal, apart from the
 * changes listed in tests/compat/known-changes.mjs. Run `node scripts/build.mjs` first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expectedFrom } from "./compat/known-changes.mjs";

const here = new URL(".", import.meta.url).pathname;
const html = await readFile(new URL("../dist/index.html", import.meta.url));
const server = createServer((q, r) => r.writeHead(200, { "Content-Type": "text/html" }).end(html));
await new Promise(r => server.listen(0, r));
const url = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
test.after(async () => { await browser.close(); server.close(); });

const snapshots = (await readdir(join(here, "compat"))).filter(f => /^release-.+\.json$/.test(f));

async function freshPage() {
  const page = await (await browser.newContext({ reducedMotion: "reduce", acceptDownloads: true })).newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(url);
  await page.waitForSelector(".card");
  return { page, errors };
}

async function exportNow(page) {
  await page.click("[data-act=tab][data-id=data]");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=export]")]);
  return JSON.parse(await readFile(await dl.path(), "utf8"));
}

/* Every field of every old record must come back unchanged; new fields with defaults are fine. */
function assertKept(actual, expected, label) {
  for (const kind of ["coffees", "brews"]) {
    const got = new Map(actual[kind].map(r => [r.id, r]));
    for (const old of expected[kind]) {
      const now = got.get(old.id);
      assert.ok(now, `${label}: ${kind} ${old.id} is missing`);
      for (const [k, v] of Object.entries(old)) {
        assert.deepEqual(now[k], v, `${label}: ${kind} ${old.id} field "${k}" changed`);
      }
    }
  }
  for (const [id, d] of Object.entries(expected.photos)) {
    assert.equal(actual.photos[id], d, `${label}: photo ${id} is missing or changed`);
  }
  for (const m of expected.methods) {
    assert.deepEqual(actual.methods.find(x => x.id === m.id), m, `${label}: custom method ${m.name} is missing or changed`);
  }
  assert.ok(actual.version >= expected.version, `${label}: export version went down`);
}

for (const file of snapshots) {
  const snap = JSON.parse(await readFile(join(here, "compat", file), "utf8"));
  const expected = expectedFrom(snap.export, snap.release);

  test(`release ${snap.release}: stored data opens in this build`, async () => {
    const { page, errors } = await freshPage();
    await page.evaluate(store => new Promise(res => {
      const r = indexedDB.open("beanbook");
      r.onsuccess = () => {
        const tx = r.result.transaction("kv", "readwrite"), st = tx.objectStore("kv");
        st.clear();
        Object.entries(store).forEach(([k, v]) => st.put(v, k));
        tx.oncomplete = res;
      };
    }), snap.store);
    await page.reload();
    await page.waitForSelector(".card");
    if (await page.$(".news")) {
      await page.click(".sheet [data-act=close-sheet]");
    }
    assertKept(await exportNow(page), expected, `stored ${snap.release}`);
    assert.deepEqual(errors, []);
  });

  test(`release ${snap.release}: export file imports into this build`, async () => {
    const { page, errors } = await freshPage();
    const f = join(tmpdir(), `beanbook-compat-${snap.release}.json`);
    await writeFile(f, JSON.stringify(snap.export));
    await page.click("[data-act=tab][data-id=data]");
    await page.setInputFiles("#import-file", f);
    await page.click("[data-act=import-merge]");
    assertKept(await exportNow(page), expected, `import ${snap.release}`);
    assert.deepEqual(errors, []);
  });
}
