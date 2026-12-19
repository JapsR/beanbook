/**
 * Button handlers for sharing, opening what someone shared, and the recipes kept on a coffee.
 */
import { closeSheet, confirmSheet } from "../../ui/sheet.js";
import { toast } from "../../ui/toast.js";
import { state } from "../../data/state.js";
import { brewForm } from "../brews/brew-form.js";
import { render } from "../../app/render.js";
import { deleteRecipe, mergeReceived, openPaste, openPasted, pickForReceived, receivedData, receivedFor, receivedForNew, saveReceivedCoffee } from "./received-sheet.js";
import { copyShare, copyText, openShare, sendShare } from "./share-sheet.js";

export const shareActions = {
  "share-coffee": id => openShare(state.coffees[id]),
  "share-brew": id => {
    const b = state.brews[id];
    b && openShare(state.coffees[b.coffeeId], b);
  },
  "share-copy": () => copyShare(), "share-send": () => sendShare(),
  "add-from-link": () => openPaste(), "paste-open": () => openPasted(),
  "received-new": () => saveReceivedCoffee(), "received-merge": () => mergeReceived(),
  "received-pick": () => pickForReceived(), "received-for": id => receivedFor(id), "received-for-new": () => receivedForNew(),
  "received-copy": () => copyText(`${location.origin}${location.pathname}#share-${receivedData()}`),
  "brew-recipe": (id, el) => {
    const c = state.coffees[el.dataset.coffee], r = c && c.recipes.find(x => x.id === id);
    r && brewForm(c.id, r, "shared");
  },
  "ask-del-recipe": (id, el) => confirmSheet("Remove this recipe?", "You can add it again from the link it came in.", "Remove", "del-recipe", `${el.dataset.coffee}/${id}`),
  "del-recipe": ref => {
    deleteRecipe(...ref.split("/"));
    closeSheet();
    render();
    toast("Recipe removed");
  }
};
