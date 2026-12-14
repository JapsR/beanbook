/**
 * Saves what a release stores and exports, so later releases can be tested against it (tests/compat.test.mjs).
 * Run once for every release, before it is published:  node scripts/compat-snapshot.mjs
 * It loads tests/compat/seed.json into the built app (dist/, or the folder given as first argument), then writes
 * tests/compat/release-<version>.json with the documents as stored in the browser and the app's own export.
 * Add new fields and methods to seed.json when a release adds them; never edit an existing release-*.json.
 */
import { chromium } from "playwright";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";

const dist = process.argv[2] || "dist", root = new URL("..", import.meta.url).pathname;
const version = process.argv[3] || (await import(join(root, "src/features/whats-new/changelog.js"))).APP_VERSION;
const html = await readFile(join(dist, "index.html"));
const server = createServer((q, r) => r.writeHead(200, { "Content-Type": "text/html" }).end(html));
await new Promise(r => server.listen(0, r));
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await (await browser.newContext({ reducedMotion: "reduce", acceptDownloads: true })).newPage();
await page.goto(`http://localhost:${server.address().port}/`);
await page.waitForSelector(".card");
await page.click("[data-act=tab][data-id=data]");
await page.setInputFiles("#import-file", join(root, "tests/compat/seed.json"));
await page.click("[data-act=import-merge]");
await page.waitForTimeout(500);
const store = await page.evaluate(() => new Promise(res => {
  const r = indexedDB.open("beanbook");
  r.onsuccess = () => {
    const st = r.result.transaction("kv").objectStore("kv"), k = st.getAllKeys(), v = st.getAll();
    v.onsuccess = () => res(Object.fromEntries(k.result.map((key, i) => [key, v.result[i]])));
  };
}));
await page.click("[data-act=tab][data-id=data]");
const [dl] = await Promise.all([page.waitForEvent("download"), page.click("[data-act=export]")]);
const exported = JSON.parse(await readFile(await dl.path(), "utf8"));
const file = join(root, `tests/compat/release-${version}.json`);
await writeFile(file, JSON.stringify({ release: version, store, export: exported }, null, 1) + "\n");
console.log(`Wrote ${file}: ${Object.keys(store).length} stored documents, ${exported.coffees.length} coffees, ${exported.brews.length} preparations.`);
await browser.close();
server.close();
