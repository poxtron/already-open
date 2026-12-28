import { DEFAULTS, toHost, toParam, toRule } from "./url.js";

const boxes = ["insideLinks", "ignoreHash", "ignoreSearch"].map((id) => document.getElementById(id));
// Text boxes with one entry per line, and what cleans up each line.
const lists = [["ignoreParams", toParam], ["skipSites", toHost], ["pageRules", toRule]]
  .map(([id, clean]) => ({ box: document.getElementById(id), clean }));
const status = document.getElementById("status");

async function save() {
  const entries = ({ box, clean }) => [...new Set(box.value.split("\n").map(clean).filter(Boolean))];
  await chrome.storage.local.set({
    ...Object.fromEntries(boxes.map((box) => [box.id, box.checked])),
    ...Object.fromEntries(lists.map((list) => [list.box.id, entries(list)])),
  });
  status.textContent = "Saved";
  setTimeout(() => { status.textContent = ""; }, 1500);
}

chrome.storage.local.get(DEFAULTS).then((settings) => {
  for (const box of boxes) box.checked = settings[box.id];
  for (const { box } of lists) box.value = settings[box.id].join("\n");
});

for (const field of [...boxes, ...lists.map((list) => list.box)]) field.addEventListener("change", save);
