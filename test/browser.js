// Runs the extension in a real Chrome with a throwaway profile. Links from
// other apps are opened the way the system does it: by launching Chrome again
// with an address. Set CHROME to use another Chrome.
import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const CHROME = process.env.CHROME || {
  darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  win32: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
}[process.platform] || "google-chrome";
const ROOT = resolve(import.meta.dirname, "..");
export const SLOW_MS = 800; // how long the /slow page takes to answer
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), "already-open-"));
  const server = createServer(async (req, res) => {
    if (req.url === "/slow") await sleep(SLOW_MS);
    if (req.url === "/redirect") return res.writeHead(302, { location: "/pr/1" }).end();
    res.writeHead(200, { "content-type": "text/html" });
    if (req.url === "/js-redirect") return res.end(`<script>location.href = "/pr/1"</script>`);
    res.end(`<title>${req.url}</title>`);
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
      const waiting = pending.get(msg.id);
      if (!waiting) continue;
      pending.delete(msg.id);
      msg.error ? waiting.fail(new Error(msg.error.message)) : waiting.ok(msg.result);
    }
  });
  const cdp = (method, params = {}, sessionId) =>
    new Promise((ok, fail) => {
      const id = ++nextId;
      pending.set(id, { ok, fail });
      chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + "\0");
    });

  const targets = async () => (await cdp("Target.getTargets")).targetInfos;
  async function run(target, expression) {
    const { targetId } = target;
    const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
    const { result, exceptionDetails } = await cdp(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true, userGesture: true },
      sessionId
    );
    await cdp("Target.detachFromTarget", { sessionId });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description);
    return result.value;
  }

  await sleep(1500);
  const { id } = await cdp("Extensions.loadUnpacked", { path: ROOT });
  await sleep(500);
  const optionsUrl = `chrome-extension://${id}/options.html`;

  const tabs = async () =>
    (await targets()).filter((t) => t.type === "page" && t.url.startsWith(base))
      .map((t) => t.url.slice(base.length)).sort();

  return {
    cdp,
    host: new URL(base).host,
    // Runs code in the extension, where all chrome.* calls are available.
    async inExtension(expression) {
      const find = async () =>
        (await targets()).find((t) => t.type === "service_worker" && t.url.includes(id));
      return run(await find(), expression);
    },
    // Starts the extension from scratch. Its settings are kept.
    async reloadExtension() {
      await cdp("Extensions.loadUnpacked", { path: ROOT });
      await sleep(1000);
    },
    async openOptions() {
      const target = await cdp("Target.createTarget", { url: optionsUrl });
      await sleep(500);
      return { ...target, run: (expression) => run(target, expression) };
    },
    openExternally: (path) =>
      new Promise((r) => execFile(CHROME, [...flags, base + path], { env }, r)),
    async inPage(path, expression) {
      return run((await targets()).find((t) => t.url === base + path), expression);
    },
    // Waits for these to be the open tabs, then makes sure they stay that way.
    async expectTabs(...wanted) {
      wanted.sort();
      const matches = async () => JSON.stringify(await tabs()) === JSON.stringify(wanted);
      for (const end = Date.now() + 10000; !(await matches()) && Date.now() < end; ) await sleep(100);
      await sleep(1000);
      for (const end = Date.now() + 5000; !(await matches()) && Date.now() < end; ) await sleep(100);
      assert.deepEqual(await tabs(), wanted);
    },
    async activeTab() {
      const url = await this.inExtension(
        "chrome.tabs.query({ active: true }).then((t) => t.map((x) => x.url).join())");
      return url.replaceAll(base, "");
    },
    async close() {
      chrome.kill();
      await new Promise((r) => (chrome.exitCode !== null || chrome.signalCode ? r() : chrome.once("exit", r)));
      server.closeAllConnections();
      server.close();
      await sleep(300);
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}
