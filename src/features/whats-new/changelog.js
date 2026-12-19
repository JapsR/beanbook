/**
 * What changed in each version, newest first. The first entry is the current version.
 * Add an entry here with every release that users will notice; it is shown once after updating.
 */
export const CHANGELOG = [
  {
    v: "1.7", date: "2026-12-19", items: [
      "**Share** a coffee, a preparation, or both, with a link. Use the share button on their page, or hold them in a list. Nothing is uploaded: what you share is inside the link itself.",
      "You choose whether your rating, tasting notes and own notes go along. Price, purchase date and photos never do.",
      "Open a link someone sent you to see what is in it before you add it. If it opens in another browser, use **Add from a link** on the Data page.",
      "Shared preparations become **recipes to try** on the coffee. They don't count in your journal, averages or badges until you brew them."
    ]
  },
  {
    v: "1.6", date: "2026-12-18", items: [
      "A coffee can have more than one **process**, such as Natural + Decaf.",
      "Pouring stages are now a compact table, so you see the whole recipe at once. Tap a stage to edit it.",
      "Stages can have a **duration**, and for the **Hario Switch** the position of the **valve** (open or closed).",
      "That replaces the separate Hario Switch options. What you filled in there before is kept and still shown on those preparations.",
      "Type times with a colon: on a phone, every time field now has a **:** key while you fill it in. Typing only the digits still works.",
      "Times of ten minutes and longer can be typed as digits too: 1 0 0 0 becomes 10:00."
    ]
  },
  {
    v: "1.5", date: "2026-12-14", items: [
      "Put the advanced options in your own order: hold a section, an option or a pouring stage (or drag its ⠿ grip) and move it. The list moves along as you drag. Your order is kept for that method, for the next preparation.",
      "For the **Hario Switch**, the order of *Pour-over* and *Infusion* now says which comes first."
    ]
  },
  {
    v: "1.4", date: "2026-12-13", items: [
      "**Hario Switch** is now a built-in method. Under *Show advanced options* you can note how much water goes in as pour-over (valve open) and how much as infusion (valve closed), how long the infusion lasts, and which comes first.",
      "Made your own Switch method before? Its preparations have moved to the new built-in one, pouring stages included.",
      "This *What's new* window, shown once after each update. Open it again at the bottom of the Data page."
    ]
  },
  {
    v: "1.3", date: "2026-12-01", items: [
      "Closing a preparation or coffee you changed now asks before throwing your changes away."
    ]
  },
  {
    v: "1.2", date: "2026-11-24", items: [
      "Badges follow your edits and deletes, so they can also be lost again.",
      "Long coffee notes fold away.",
      "The timer's **Pour** button replaces the template pouring stages with the pours you actually made."
    ]
  },
  {
    v: "1.1", date: "2026-11-22", items: [
      "A brew timer on the preparation form, for methods where one makes sense.",
      "Your own tasting notes, several photos per preparation, and a long-press menu on coffees and preparations."
    ]
  }
];

export const APP_VERSION = CHANGELOG[0].v;

/* Compares "1.10" and "1.9" as version numbers: negative, zero or positive. */
export function cmpVersion(a, b) {
  const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) {
      return d;
    }
  }
  return 0;
}
