import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch } from "./browser.js";

let b;
before(async () => {
  b = await launch();
  await b.openExternally("/a");
  await b.expectTabs("/a");
});
after(() => b?.close());

const press = (times = 1) => b.inExtension(`chrome.tabs.query({ active: true }).then(([tab]) => {
  for (let i = 0; i < ${times}; i++) chrome.action.onClicked.dispatch(tab);
  return new Promise((r) => setTimeout(r, 300));
})`);
const badge = () => b.inExtension("chrome.action.getBadgeText({})");
const title = () => b.inExtension("chrome.action.getTitle({})");

test("the button turns the extension off", async () => {
  assert.equal(await badge(), "");
  await press();
  assert.equal(await badge(), "OFF");
  assert.equal(await title(), "Already Open is off. Click to turn it on.");
  await b.openExternally("/a");
  await b.inPage("/a", `void window.open("/a")`);
  await b.expectTabs("/a", "/a", "/a");
});

test("saving the settings keeps it off", async () => {
  const options = await b.openOptions();
  await options.run("ignoreSearch.click()");
  await b.openExternally("/a?b=1");
  await b.expectTabs("/a", "/a", "/a", "/a?b=1");
  assert.equal(await badge(), "OFF");
  assert.deepEqual(
    await options.run("chrome.storage.local.get().then((s) => [s.enabled, s.ignoreSearch])"),
    [false, true]
  );
});

test("it is still off after the extension starts again", async () => {
  // A new worker and an empty badge, as after restarting Chrome.
  await b.inExtension(`globalThis.old = true; chrome.action.setBadgeText({ text: "" }).then(() => 1)`);
  await b.reloadExtension();
  assert.equal(await b.inExtension("globalThis.old === undefined"), true);
  assert.equal(await badge(), "OFF");
  await b.openExternally("/a");
  await b.expectTabs("/a", "/a", "/a", "/a", "/a?b=1");
});

test("the button turns it on again", async () => {
  await press();
  assert.equal(await badge(), "");
  assert.equal(await title(), "Already Open is on. Click to turn it off.");
  await b.openExternally("/a");
  await b.expectTabs("/a", "/a", "/a", "/a", "/a?b=1");
});

test("two quick clicks leave it as it was", async () => {
  await press(2);
  assert.equal(await badge(), "");
  assert.equal(await b.inExtension("chrome.storage.local.get().then((s) => s.enabled)"), true);
});
