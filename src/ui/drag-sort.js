/**
 * Reordering a list by dragging, with the list rearranging live as the item passes the others.
 *
 * A list opts in with data-sort on its container; its direct children with class "sortable" can be moved.
 * Touch: hold an item still for SORT_HOLD_MS (anywhere on it), then drag. Mouse: press its .grip and drag, or
 * hold anywhere on it. When the order changed, an "input" event bubbles from the item, so forms see the change.
 */
const SORT_HOLD_MS = 350;
const SORT_SLOP_PX = 10;   // moving further than this before the hold completes is a scroll, not a drag
const drag = { timer: 0, item: null, list: null, x: 0, y: 0, grab: 0, on: false, moved: false, swallow: false };

const sortables = list => [...list.children].filter(el => el.classList.contains("sortable"));

function sortCancelHold() {
  clearTimeout(drag.timer);
  drag.timer = 0;
  drag.item?.classList.remove("pressing");
  if (!drag.on) {
    drag.item = null;
  }
}

function sortStart() {
  const { item, list } = drag;
  drag.timer = 0;
  drag.on = true;
  drag.moved = false;
  drag.grab = drag.y - item.getBoundingClientRect().top;
  item.classList.remove("pressing");
  item.classList.add("dragging");
  document.body.classList.add("sorting");
  if (item.contains(document.activeElement)) {
    document.activeElement.blur();
  }
  getSelection()?.removeAllRanges();
  navigator.vibrate?.(10);
  list.dataset.before = sortables(list).indexOf(item);
}

function sortMove(y) {
  const { item, list } = drag;
  const top = y - list.getBoundingClientRect().top - drag.grab;   // where the item's top should be, in list coordinates
  const mid = top + item.offsetHeight / 2;
  const others = sortables(list).filter(el => el !== item);
  const before = others.find(el => mid < el.offsetTop + el.offsetHeight / 2) || null;
  const nextNow = sortables(list).slice(sortables(list).indexOf(item) + 1)[0] || null;
  if (before !== nextNow) {
    const was = new Map(others.map(el => [el, el.offsetTop]));
    if (before) {
      list.insertBefore(item, before);
    } else {
      others[others.length - 1].after(item);
    }
    drag.moved = true;
    /* the items that made room slide into their new place instead of jumping */
    others.forEach(el => {
      const dy = was.get(el) - el.offsetTop;
      if (dy) {
        el.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
      }
    });
  }
  item.style.transform = `translateY(${top - item.offsetTop}px)`;
}

function sortEnd() {
  const { item, list } = drag;
  sortCancelHold();
  if (!drag.on) {
    return;
  }
  drag.on = false;
  drag.item = null;
  drag.swallow = true;   // the click that ends a drag must not focus a field or press a button (cleared by the next press)
  const from = item.style.transform;
  item.style.transform = "";
  item.classList.remove("dragging");
  document.body.classList.remove("sorting");
  if (from) {
    item.animate([{ transform: from }, { transform: "none" }], { duration: 140, easing: "ease-out" });
  }
  if (sortables(list).indexOf(item) !== Number(list.dataset.before)) {
    item.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

export function bindDragSort() {
  document.addEventListener("pointerdown", e => {
    drag.swallow = false;
    const item = e.target.closest("[data-sort] > .sortable");
    if (!item || e.button > 0 || e.target.closest("button")) {
      return;
    }
    sortCancelHold();
    Object.assign(drag, { item, list: item.parentElement, x: e.clientX, y: e.clientY });
    if (e.pointerType === "mouse" && e.target.closest(".grip")) {
      e.preventDefault();
      sortStart();
      return;
    }
    item.classList.add("pressing");
    drag.timer = setTimeout(sortStart, SORT_HOLD_MS);
  });
  document.addEventListener("pointermove", e => {
    if (drag.timer && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > SORT_SLOP_PX) {
      sortCancelHold();
    } else if (drag.on) {
      e.preventDefault();
      sortMove(e.clientY);
    }
  });
  ["pointerup", "pointercancel"].forEach(t => document.addEventListener(t, sortEnd));
  document.addEventListener("scroll", () => drag.timer && sortCancelHold(), true);
  /* while dragging on a touch screen, the finger moves the item, not the page */
  document.addEventListener("touchmove", e => {
    if (drag.on) {
      e.preventDefault();
    }
  }, { passive: false });
  /* a long press on a phone would otherwise open the text selection or a context menu */
  document.addEventListener("contextmenu", e => {
    if (drag.on || drag.timer) {
      e.preventDefault();
    }
  });
  document.addEventListener("selectstart", e => {
    if (drag.on) {
      e.preventDefault();
    }
  });
  document.addEventListener("click", e => {
    if (drag.swallow) {
      drag.swallow = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
}
