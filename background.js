import { DEFAULTS, findMatch, isSkipped, isWeb, jumpTo } from "./url.js";

// Follow a new tab through redirects for this long after its first page.
const WATCH_MS = 10000;
// Ignore tabs created while Chrome is opening its startup pages.
const STARTUP_MS = 5000;

let ignoreUntil = 0;
const fresh = new Map(); // new tab id -> time to stop watching, 0 before its first page
const closing = new Set(); // duplicates being closed, never a place to switch to

// Kept in memory so a new tab never waits for storage.
let settings = chrome.storage.local.get(DEFAULTS);
chrome.storage.onChanged.addListener(() => {
  settings = chrome.storage.local.get(DEFAULTS);
  showState();
});

async function showState() {
  const { enabled } = await settings;
  chrome.action.setBadgeText({ text: enabled ? "" : "OFF" });
  chrome.action.setTitle({
    title: enabled ? "Already Open is on. Click to turn it off." : "Already Open is off. Click to turn it on.",
  });
}

chrome.action.setBadgeBackgroundColor({ color: "#666" });
// Chrome forgets the badge when it restarts.
showState();

chrome.action.onClicked.addListener(async () => {
  // Changed in memory first, so a quick second click sees the first one.
  settings = settings.then((s) => ({ ...s, enabled: !s.enabled }));
  const { enabled } = await settings;
  chrome.storage.local.set({ enabled });
});

async function check(tabId, url) {
  const [current, tabs] = await Promise.all([settings, chrome.tabs.query({})]);
  if (!current.enabled) {
    // Opened while off: it stays, even if the extension is turned on next.
    fresh.delete(tabId);
    return;
  }
  const tab = tabs.find((t) => t.id === tabId);
  if (!tab || !fresh.has(tabId) || isSkipped(url, current.skipSites)) return;

  const others = tabs.filter(
    (t) => t.id !== tabId && t.incognito === tab.incognito && !closing.has(t.id)
  );
  const match = findMatch(others, url, current);
  if (!match) return;

  // Claimed before anything else runs, so two copies opened at the same time
  // cannot close each other.
  fresh.delete(tabId);
  closing.add(tabId);
  try {
    // Sign-in and similar pop-ups are left alone.
    if ((await chrome.windows.get(tab.windowId)).type === "popup") return;
    const jump = jumpTo(match.url || match.pendingUrl, url);
    await chrome.tabs.update(match.id, { active: true, ...(jump && { url: jump }) });
    await Promise.all([
      chrome.tabs.remove(tabId),
      chrome.windows.update(match.windowId, { focused: true }),
    ]);
  } finally {
    closing.delete(tabId);
  }
}

// A tab can be closed while it is being checked; there is nothing to do then.
const safeCheck = (tabId, url) => check(tabId, url).catch(() => {});

chrome.runtime.onStartup.addListener(() => {
  ignoreUntil = Date.now() + STARTUP_MS;
});

chrome.tabs.onCreated.addListener(async (tab) => {
  if (Date.now() < ignoreUntil) return;
  // "Duplicate tab" and reopened tabs start with their address already set.
  if (tab.url) return;
  // New tab page, settings, etc.
  if (tab.pendingUrl && !isWeb(tab.pendingUrl)) return;
  fresh.set(tab.id, 0);
  // Links from other apps come with their address, before anything loads.
  if (tab.pendingUrl && (await settings).insideLinks) safeCheck(tab.id, tab.pendingUrl);
});

// Links clicked in Chrome get their address here, still before loading.
chrome.webNavigation.onBeforeNavigate.addListener(async (nav) => {
  if (nav.frameId !== 0 || fresh.get(nav.tabId) !== 0 || !isWeb(nav.url)) return;
  if ((await settings).insideLinks) safeCheck(nav.tabId, nav.url);
});

chrome.webNavigation.onCommitted.addListener(async (nav) => {
  if (nav.frameId !== 0 || !fresh.has(nav.tabId) || !isWeb(nav.url)) return;
  if (fresh.get(nav.tabId) === 0) {
    fresh.set(nav.tabId, Date.now() + WATCH_MS);
    // "start_page" is how Chrome reports a link handed over by another app.
    if (nav.transitionType !== "start_page" && !(await settings).insideLinks) {
      fresh.delete(nav.tabId);
      return;
    }
  } else if (!nav.transitionQualifiers.includes("client_redirect")) {
    // You went somewhere else in the new tab: it is yours now.
    fresh.delete(nav.tabId);
    return;
  }
  if (Date.now() < fresh.get(nav.tabId)) safeCheck(nav.tabId, nav.url);
});

// Some sites tidy up the address after loading.
chrome.webNavigation.onHistoryStateUpdated.addListener((nav) => {
  if (nav.frameId === 0 && Date.now() < (fresh.get(nav.tabId) || 0)) safeCheck(nav.tabId, nav.url);
});

chrome.tabs.onRemoved.addListener((tabId) => fresh.delete(tabId));
