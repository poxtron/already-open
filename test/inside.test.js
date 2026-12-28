import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch } from "./browser.js";

let b;
before(async () => {
  b = await launch();
  await b.openExternally("/pr/1");
  await b.openExternally("/other");
  await b.expectTabs("/pr/1", "/other");
});
after(() => b?.close());

const click = (path) => `{
  const a = document.createElement("a");
  a.href = ${JSON.stringify(path)};
  a.target = "_blank";
  document.body.append(a);
  a.click();
}`;

test("a link that opens a new tab reuses the open page", async () => {
  await b.inPage("/other", click("/pr/1"));
  await b.expectTabs("/pr/1", "/other");
  assert.equal(await b.activeTab(), "/pr/1");
});

test("a link to a page that is not open gets its tab", async () => {
  await b.inPage("/other", click("/pr/2"));
  await b.expectTabs("/pr/1", "/pr/2", "/other");
});

test("pop-up windows are left alone", async () => {
  await b.inPage("/other", `void window.open("/pr/2", "", "popup,width=300,height=300")`);
  await b.expectTabs("/pr/1", "/pr/2", "/pr/2", "/other");
});

test("Duplicate tab still works", async () => {
  await b.inExtension(`chrome.tabs.query({}).then((tabs) =>
    chrome.tabs.duplicate(tabs.find((t) => t.url.endsWith("/other")).id)).then(() => 1)`);
  await b.expectTabs("/pr/1", "/pr/2", "/pr/2", "/other", "/other");
});
