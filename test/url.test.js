import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULTS, findMatch, isSkipped, jumpTo, toHost, toParam, toRule } from "../url.js";

const same = (link, open, settings = {}) =>
  Boolean(findMatch([{ url: open }], link, { ...DEFAULTS, ...settings }));
const PR = "https://github.com/o/r/pull/1";
const DOC = "https://docs.google.com/document/d/1AbCdEfGhIjK_-x";
const SHEET = "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjK_-x";

test("same page", () => {
  assert(same(PR, PR));
  assert(!same(PR, PR + "/files"));
  assert(!same(PR, "chrome://settings/"));
});

test("# part", () => {
  assert(same(PR + "#review-1", PR));
  assert(same(PR, PR + "#review-1"));
  assert(!same(PR + "#review-1", PR, { ignoreHash: false }));
  assert(!same("https://app.com/#/a", "https://app.com/#/b"));
  assert(!same("https://app.com/#!a", "https://app.com/"));
});

test("? part", () => {
  assert(!same(PR + "?a=1", PR));
  assert(!same(PR + "?a=1", PR + "?a=2"));
  assert(same(PR + "?a=1", PR + "?a=2", { ignoreSearch: true }));
  assert(!same(PR + "/files?a=1", PR + "?a=1", { ignoreSearch: true }));
});

test("tracking tags", () => {
  assert(same(PR + "?utm_source=slack&utm_medium=x", PR));
  assert(same(PR, PR + "?fbclid=abc"));
  assert(same(PR + "?a=1&gclid=z", PR + "?a=1"));
  assert(!same(PR + "?a=1&gclid=z", PR + "?a=2"));
  assert(!same(PR + "?utmost=1", PR));
});

test("parameters to ignore", () => {
  const ignoreParams = ["ref", "trk*"];
  assert(same(PR + "?ref=a", PR, { ignoreParams }));
  assert(same(PR + "?a=1&trk_x=2&trk=3", PR + "?a=1", { ignoreParams }));
  assert(!same(PR + "?refs=a", PR, { ignoreParams }));
  assert(!same(PR + "?a=1&ref=2", PR + "?a=2", { ignoreParams }));
  assert.equal(toParam(" ?Ref=abc "), "ref");
  assert.equal(toParam("trk*"), "trk*");
  assert.equal(toParam("*"), null);
  assert.equal(toParam(""), null);
});

test("Google files", () => {
  assert(same(DOC + "/edit?usp=sharing", DOC + "/edit?tab=t.0"));
  assert(same(DOC, DOC + "/edit?tab=t.0#heading=h.1"));
  assert(same(DOC.replace("/d/", "/u/1/d/") + "/edit", DOC + "/edit"));
  assert(same(SHEET + "/edit?gid=5#gid=5", SHEET + "/edit?gid=0#gid=0"));
  assert(!same(DOC + "/edit", DOC + "zz/edit"));
  assert(!same(DOC + "/edit", SHEET + "/edit"));
  assert(!same(DOC + "/edit?tab=t.abc", DOC + "/edit?tab=t.0"));
  assert(!same(DOC + "/edit?disco=AAA", DOC + "/edit"));
  assert(!same(DOC + "/copy", DOC + "/edit"));
  assert(!same(DOC + "/export?format=pdf", DOC + "/edit"));
});

test("exact match wins", () => {
  const tabs = [{ id: 1, url: PR + "#a" }, { id: 2, url: PR + "#b" }];
  assert.equal(findMatch(tabs, PR + "#b", DEFAULTS).id, 2);
});

test("jumps without changing the rest of the open address", () => {
  assert.equal(jumpTo(PR, PR + "#c"), PR + "#c");
  assert.equal(jumpTo(PR + "?a=1", PR + "?a=1&utm_source=x#c"), PR + "?a=1#c");
  assert.equal(jumpTo(PR + "#c", PR + "#c"), undefined);
  assert.equal(jumpTo(PR + "#c", PR), undefined);
  assert.equal(jumpTo(SHEET + "/edit?gid=0#gid=0", SHEET + "/edit?gid=5"), SHEET + "/edit?gid=0#gid=5");
});

test("site list", () => {
  assert.equal(toHost(" *.Example.com "), "example.com");
  assert.equal(toHost("https://a.com/x"), "a.com");
  assert.equal(toHost(""), null);
  assert(isSkipped("https://mail.a.com/", ["a.com"]));
  assert(!isSkipped("https://ba.com/", ["a.com"]));
});

test("page rules", () => {
  const pageRules = ["github.com/*/*/pull/*"];
  const FILES = PR + "/files?w=1#diff-2";
  assert(!same(FILES, PR));
  assert(same(FILES, PR, { pageRules }));
  assert(same(PR + "/", PR + "/commits/abc#x", { pageRules }));
  assert(same(PR + "?a=1", PR + "?a=2", { pageRules }));
  assert(!same(PR + "/files", PR + "2/files", { pageRules }));
  assert(!same(PR, PR + "2", { pageRules }));
  assert(!same(PR + "/files", "https://github.com/o/other/pull/1", { pageRules }));
  assert(!same(PR + "/files", "https://gist.github.com/o/r/pull/1", { pageRules }));
  assert(!same("https://github.com/o/r/pull/", "https://github.com/o/r/pull", { pageRules }));
  assert(!same("https://github.com/o/r/issues/1/a", "https://github.com/o/r/issues/1", { pageRules }));
  assert(same("http://localhost:1/a/b", "http://localhost:1/a", { pageRules: ["x.com/*", "localhost:1/*"] }));
  assert(!same("http://localhost:1/a/b", "http://localhost:2/a", { pageRules: ["localhost:1/*"] }));
});

test("exact match wins over a rule", () => {
  const tabs = [{ id: 1, url: PR }, { id: 2, url: PR + "/files" }];
  const settings = { ...DEFAULTS, pageRules: ["github.com/*/*/pull/*"] };
  assert.equal(findMatch(tabs, PR + "/files#x", settings).id, 2);
  assert.equal(findMatch(tabs, PR + "/commits", settings).id, 1);
});

test("jumps to another path only for a # part", () => {
  assert.equal(jumpTo(PR, PR + "/files"), undefined);
  assert.equal(jumpTo(PR + "#a", PR + "/files?w=1#b"), PR + "/files?w=1#b");
  assert.equal(jumpTo(PR + "?a=1", PR + "?a=2#b"), PR + "?a=1#b");
  assert.equal(jumpTo(DOC + "/edit?tab=t.0", DOC + "#heading=h.1"), DOC + "/edit?tab=t.0#heading=h.1");
});

test("rule list", () => {
  assert.equal(toRule(" https://GitHub.com/*/*/Pull/*/?a=1#x "), "github.com/*/*/Pull/*");
  assert.equal(toRule("localhost:3000/a//"), "localhost:3000/a");
  for (const line of ["", "  ", "github.com", "github.com/", "github.com/?a=1", "a b/c", "*.a.com/b", "ftp://a.com/b"]) {
    assert.equal(toRule(line), null, line);
  }
});
