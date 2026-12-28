const DEFAULTS = { ignoreHash: true, skipSites: [] };

// Follow a new tab through redirects for this long.
const WATCH_MS = 10000;
// Ignore tabs created while Chrome is opening its startup pages.
const STARTUP_MS = 5000;

// Chrome reports a URL handed over by another app as "start_page" on Linux,
// macOS and Windows. "auto_toplevel" is the newer internal name for the same.
const EXTERNAL = ["start_page", "auto_toplevel"];

let ignoreUntil = 0;
const created = new Set(); // new tabs waiting for their first page
const watched = new Map(); // tab id -> time to stop watching

const isWeb = (url) => /^https?:/.test(url || "");
const noHash = (url) => (url || "").split("#")[0];
// "#/page" and "#!page" are real pages in some web apps, not positions.
const isRoute = (url) => /#[/!]/.test(url || "");

function isSkipped(url, sites) {
  const host = new URL(url).hostname;
  return sites.some((site) => host === site || host.endsWith("." + site));
}

function findMatch(tabs, url, ignoreHash) {
  const exact = tabs.find((t) => t.url === url);
  if (exact || !ignoreHash || isRoute(url)) return exact;
  return tabs.find((t) => !isRoute(t.url) && noHash(t.url) === noHash(url));
}

async function check(tabId, url) {
  if (!watched.has(tabId) || !isWeb(url)) return;
  if (Date.now() > watched.get(tabId)) {
    watched.delete(tabId);
    return;
  }

  const { ignoreHash, skipSites } = await chrome.storage.local.get(DEFAULTS);
  if (isSkipped(url, skipSites)) return;

  const tab = await chrome.tabs.get(tabId);
  const others = (await chrome.tabs.query({})).filter(
    (t) => t.id !== tabId && t.incognito === tab.incognito
  );
  const match = findMatch(others, url, ignoreHash);
  if (!match || !watched.delete(tabId)) return;

  const props = { active: true };
  // Same page, different position: send the open tab to the new position.
  if (match.url !== url && url.includes("#")) props.url = url;
  await chrome.tabs.update(match.id, props);
  await chrome.windows.update(match.windowId, { focused: true });
  await chrome.tabs.remove(tabId);
}

// A tab can be closed while it is being checked; there is nothing to do then.
const safeCheck = (tabId, url) => check(tabId, url).catch(() => {});

chrome.runtime.onStartup.addListener(() => {
  ignoreUntil = Date.now() + STARTUP_MS;
});

chrome.tabs.onCreated.addListener((tab) => {
  const url = tab.pendingUrl || tab.url;
  if (Date.now() < ignoreUntil) return;
  if (url && !isWeb(url)) return; // new tab page, settings, etc.
  created.add(tab.id);
});

// The first page of a new tab tells us where the link came from.
chrome.webNavigation.onCommitted.addListener((nav) => {
  if (nav.frameId !== 0 || !created.delete(nav.tabId)) return;
  if (!EXTERNAL.includes(nav.transitionType)) return;
  watched.set(nav.tabId, Date.now() + WATCH_MS);
  safeCheck(nav.tabId, nav.url);
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url) safeCheck(tabId, change.url);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  created.delete(tabId);
  watched.delete(tabId);
});
