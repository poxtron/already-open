import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { launch } from "./browser.js";

let b, options;
before(async () => {
  b = await launch();
  await b.openExternally("/o/pull/53");
  await b.expectTabs("/o/pull/53");
  options = await b.openOptions();
});
after(() => b?.close());

const fill = (id, text) => options.run(`${id}.value = ${JSON.stringify(text)};
  ${id}.dispatchEvent(new Event("change"))`);

test("rules are cleaned up when saved", async () => {
  await fill("pageRules", `http://${b.host}/*/pull/*/?a=1#b\n\nexample.com\nhttps://GitHub.com/*/*/pull/*\n`);
  assert.deepEqual(
    await options.run("chrome.storage.local.get().then((s) => s.pageRules)"),
    [`${b.host}/*/pull/*`, "github.com/*/*/pull/*"]
  );
});

test("a page under the same rule is shown without changing it", async () => {
  await b.inPage("/o/pull/53", "window.kept = true");
  await b.openExternally("/o/pull/53/files?w=1");
  await b.expectTabs("/o/pull/53");
  assert.equal(await b.activeTab(), "/o/pull/53");
  await b.inPage("/o/pull/53", `void window.open("/o/pull/53/commits")`);
  await b.expectTabs("/o/pull/53");
  assert.equal(await b.inPage("/o/pull/53", "window.kept"), true);
});

test("a # part on the same path jumps without reloading", async () => {
  await b.openExternally("/o/pull/53#c1");
  await b.expectTabs("/o/pull/53#c1");
  assert.equal(await b.inPage("/o/pull/53#c1", "window.kept"), true);
});

test("a # part on another path opens the link in the open tab", async () => {
  await b.openExternally("/o/pull/53/files?w=1#diff");
  await b.expectTabs("/o/pull/53/files?w=1#diff");
});

test("other values are other pages", async () => {
  await b.openExternally("/o/pull/531");
  await b.openExternally("/x/pull/53");
  await b.expectTabs("/o/pull/53/files?w=1#diff", "/o/pull/531", "/x/pull/53");
});

test("sites to leave alone win over rules", async () => {
  await fill("skipSites", "127.0.0.1");
  await b.openExternally("/o/pull/531/files");
  await b.expectTabs("/o/pull/53/files?w=1#diff", "/o/pull/531", "/o/pull/531/files", "/x/pull/53");
});
