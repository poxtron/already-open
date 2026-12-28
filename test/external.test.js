import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch, SLOW_MS } from "./browser.js";

let b;
before(async () => { b = await launch(); });
after(() => b?.close());

test("new pages open in tabs", async () => {
  await b.openExternally("/pr/1");
  await b.openExternally("/other");
  await b.expectTabs("/pr/1", "/other");
});

test("an open page is reused and shown", async () => {
  await b.openExternally("/pr/1");
  await b.expectTabs("/pr/1", "/other");
  assert.equal(await b.activeTab(), "/pr/1");
});

test("the page you are on is reused too", async () => {
  await b.openExternally("/pr/1");
  await b.expectTabs("/pr/1", "/other");
});

test("redirects to an open page reuse it", async () => {
  await b.openExternally("/redirect");
  await b.expectTabs("/pr/1", "/other");
  await b.openExternally("/js-redirect");
  await b.expectTabs("/pr/1", "/other");
});

test("tracking tags are ignored, and # jumps in the open tab", async () => {
  await b.openExternally("/pr/1?utm_source=slack#review-2");
  await b.expectTabs("/pr/1#review-2", "/other");
});

test("the same new link opened twice at once keeps one tab", async () => {
  await Promise.all([b.openExternally("/twice"), b.openExternally("/twice")]);
  await b.expectTabs("/pr/1#review-2", "/other", "/twice");
});

test("the duplicate is closed before a slow page answers", async () => {
  await b.openExternally("/slow");
  await b.expectTabs("/pr/1#review-2", "/other", "/twice", "/slow");
  await b.inExtension(`globalThis.times = [];
    chrome.tabs.onCreated.addListener(() => times.push(performance.now()));
    chrome.tabs.onRemoved.addListener(() => times.push(performance.now())); 1`);
  await b.openExternally("/slow");
  await b.expectTabs("/pr/1#review-2", "/other", "/twice", "/slow");
  const ms = await b.inExtension("times[1] - times[0]");
  console.log(`duplicate closed after ${ms.toFixed(0)} ms`);
  assert(ms < SLOW_MS, `took ${ms} ms`);
});
