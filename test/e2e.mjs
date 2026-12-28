// Runs the extension in a real Chrome with a throwaway profile, and opens
// links the way another app does: by launching Chrome again with a URL.
// Usage: xvfb-run -a node test/e2e.mjs   (CHROME=/path/to/chrome to override)
import { spawn, execFile } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const CHROME = process.env.CHROME || {
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
}[process.platform] || "google-chrome";
const ROOT = resolve(import.meta.dirname, "..");
const profile = mkdtempSync(join(tmpdir(), "already-open-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = createServer((req, res) => {
  if (req.url === "/redirect") return res.writeHead(302, { location: "/pr/1" }).end();
  res.writeHead(200, { "content-type": "text/html" });
  res.end(`<title>${req.url}</title><a id="a" href="/pr/1" target="_blank">link</a>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const flags = [`--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check"];
if (process.platform === "linux") flags.push("--ozone-platform=x11", "--password-store=basic");
if (process.platform === "darwin") flags.push("--use-mock-keychain");
const env = { ...process.env };
delete env.WAYLAND_DISPLAY;

const chrome = spawn(
  CHROME,
  [...flags, "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "about:blank"],
  { env, stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] }
);

let nextId = 0;
let buffer = "";
const pending = new Map();
chrome.stdio[4].on("data", (data) => {
  buffer += data;
  const parts = buffer.split("\0");
  buffer = parts.pop();
  for (const part of parts) {
    const msg = JSON.parse(part);
    if (!pending.has(msg.id)) continue;
    const { ok, fail } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? fail(new Error(msg.error.message)) : ok(msg.result);
  }
});
const cdp = (method, params = {}, sessionId) =>
  new Promise((ok, fail) => {
    const id = ++nextId;
    pending.set(id, { ok, fail });
    chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
  });

const targets = async () => (await cdp("Target.getTargets")).targetInfos;
const pages = async () =>
  (await targets()).filter((t) => t.type === "page" && t.url.startsWith(base))
    .map((t) => t.url.slice(base.length)).sort();
async function run(target, expression) {
  const { sessionId } = await cdp("Target.attachToTarget", { targetId: target.targetId, flatten: true });
  const { result, exceptionDetails } = await cdp(
    "Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
  await cdp("Target.detachFromTarget", { sessionId });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
  return result.value;
}
const worker = async (id) =>
  (await targets()).find((t) => t.type === "service_worker" && t.url.includes(id));
const openExternally = async (path) => {
  await new Promise((r) => execFile(CHROME, [...flags, base + path], { env }, r));
};

let failed = 0;
// Waits for the wanted result, since a tab is closed a moment after it opens.
async function expect(name, read, wanted) {
  const same = (value) => JSON.stringify(value) === JSON.stringify(wanted);
  let actual = await read();
  for (const end = Date.now() + 10000; !same(actual) && Date.now() < end; actual = await read()) {
    await sleep(200);
  }
  const ok = same(actual);
  if (!ok) failed++;
  console.log(ok ? "ok  " : "FAIL", name, ok ? "" : `\n     got  ${JSON.stringify(actual)}\n     want ${JSON.stringify(wanted)}`);
}
// For tabs that must stay open: gives the extension time to wrongly close them.
async function expectStays(name, read, wanted) {
  await sleep(3000);
  await expect(name, read, wanted);
}

try {
  await sleep(2000);
  const { id } = await cdp("Extensions.loadUnpacked", { path: ROOT });
  await sleep(1000);

  await openExternally("/pr/1");
  await expectStays("first link opens a tab", () => pages(), ["/pr/1"]);
  await openExternally("/other");
  await expect("another link opens a tab", () => pages(), ["/other", "/pr/1"]);
  await openExternally("/pr/1");
  await expectStays("same link reuses the tab", () => pages(), ["/other", "/pr/1"]);
  await expect("and switches to it", async () => run(await worker(id), "chrome.tabs.query({active:true, lastFocusedWindow:true}).then(t=>t[0].url)"), base + "/pr/1");
  await openExternally("/pr/1#review-2");
  await expect("different # jumps in the same tab", () => pages(), ["/other", "/pr/1#review-2"]);
  await openExternally("/redirect");
  await expectStays("redirect to an open page reuses it", () => pages(), ["/other", "/pr/1#review-2"]);
  await openExternally("/pr/1/files");
  await expectStays("sub-page opens a tab", () => pages(), ["/other", "/pr/1#review-2", "/pr/1/files"]);

  const other = (await targets()).find((t) => t.url === base + "/other");
  await run(other, "document.getElementById('a').click()");
  await expectStays("link clicked inside Chrome is left alone", async () => (await pages()).filter((p) => p === "/pr/1").length, 1);

  // Settings, changed through the real options page.
  const { targetId } = await cdp("Target.createTarget", { url: `chrome-extension://${id}/options.html` });
  await sleep(800);
  await run({ targetId }, `ignoreHash.click()`);
  await openExternally("/other#x");
  await expectStays("setting off: different # opens a tab", async () => (await pages()).filter((p) => p.startsWith("/other")), ["/other", "/other#x"]);
  await run({ targetId }, `skipSites.value = "https://127.0.0.1/x\\n*.Example.com"; skipSites.dispatchEvent(new Event("change"))`);
  await sleep(300);
  await expect("sites are cleaned up when saved", () => run({ targetId }, "chrome.storage.local.get().then(s=>s.skipSites)"), ["127.0.0.1", "example.com"]);
  await openExternally("/other");
  await expectStays("skipped site opens a tab", async () => (await pages()).filter((p) => p === "/other").length, 2);
} catch (error) {
  failed++;
  console.error(error);
} finally {
  chrome.kill();
  await new Promise((r) => (chrome.exitCode !== null ? r() : chrome.once("exit", r)));
  server.close();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
process.exit(failed ? 1 : 0);
