/**
 * Every intended change a release makes to data that users entered with an earlier release.
 * tests/compat.test.mjs applies these to an old release's export and then expects the current app to give
 * exactly that back: every coffee, preparation, photo and custom method, with every field unchanged.
 * Changing stored data without listing it here fails the test. Each entry says which release made it.
 */
const isSwitchName = n => /^(hario\s*)?switch$/i.test(String(n || "").trim());

export const KNOWN_CHANGES = [
  {
    release: "1.4",
    what: "A custom Switch / Hario Switch method is merged into the built-in Hario Switch (its preparations move over).",
    apply(data) {
      const ids = new Set(data.methods.filter(m => isSwitchName(m.name)).map(m => m.id));
      data.brews.forEach(b => {
        if (ids.has(b.method)) {
          b.method = "switch";
        }
      });
      data.methods = data.methods.filter(m => !ids.has(m.id));
    }
  }
];

const num = v => v.split(".").map(Number);
const newer = (a, b) => {
  const x = num(a), y = num(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] || 0) !== (y[i] || 0)) {
      return (x[i] || 0) > (y[i] || 0);
    }
  }
  return false;
};

/* The old export as the current release should return it. */
export function expectedFrom(oldExport, oldRelease) {
  const data = structuredClone(oldExport);
  KNOWN_CHANGES.filter(c => newer(c.release, oldRelease)).forEach(c => c.apply(data));
  return data;
}
