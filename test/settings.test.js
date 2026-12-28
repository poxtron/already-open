import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch } from "./browser.js";

let b, options;
before(async () => {
  b = await launch();
  await b.openExternally("/a");
  await b.expectTabs("/a");
  options = await b.openOptions();
});
after(() => b?.close());

test("including links clicked in Chrome can be turned off", async () => {
  await options.run("insideLinks.click()");
  await b.inPage("/a", `void window.open("/a")`);
  await b.expectTabs("/a", "/a");
  await b.openExternally("/a");
  await b.expectTabs("/a", "/a");
});

test("ignoring # can be turned off", async () => {
  await options.run("ignoreHash.click()");
  await b.openExternally("/a#x");
  await b.expectTabs("/a", "/a", "/a#x");
});

test("listed parameters are ignored", async () => {
  await options.run(`ignoreParams.value = "ref\\n";
    ignoreParams.dispatchEvent(new Event("change"))`);
  await b.openExternally("/a?ref=mail");
  await b.expectTabs("/a", "/a", "/a#x");
});

test("ignoring ? can be turned on", async () => {
  await b.openExternally("/q?v=1");
  await b.openExternally("/q?v=2");
  await b.expectTabs("/a", "/a", "/a#x", "/q?v=1", "/q?v=2");
  await options.run("ignoreSearch.click()");
  await b.openExternally("/q?v=3");
  await b.expectTabs("/a", "/a", "/a#x", "/q?v=1", "/q?v=2");
});

test("listed sites always open a new tab", async () => {
  await options.run(`skipSites.value = "https://127.0.0.1/x\\n*.Example.com";
    skipSites.dispatchEvent(new Event("change"))`);
  await b.openExternally("/q?v=1");
  await b.expectTabs("/a", "/a", "/a#x", "/q?v=1", "/q?v=1", "/q?v=2");
  assert.deepEqual(
    await options.run("chrome.storage.local.get().then((s) => s.skipSites)"),
    ["127.0.0.1", "example.com"]
  );
});
