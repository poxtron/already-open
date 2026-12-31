export const DEFAULTS = {
  enabled: true, // set by the toolbar button, not on the settings page
  insideLinks: true,
  ignoreHash: true,
  ignoreSearch: false,
  ignoreParams: [],
  skipSites: [],
  pageRules: [],
};

// Always ignored: added to links to track clicks, never to choose the page.
const TRACKING =
  /^(utm_\w+|fbclid|gclid|gbraid|wbraid|dclid|msclkid|yclid|ttclid|twclid|igshid|mc_cid|mc_eid|_hsenc|_hsmi)$/i;

export const isWeb = (url) => /^https?:/.test(url || "");

const noHash = (url) => url.split("#")[0];
const hashOf = (url) => url.slice(noHash(url).length);
// "#/page" and "#!page" are real pages in some web apps, not positions.
const isRoute = (hash) => /^#[/!]/.test(hash);

export function isSkipped(url, sites) {
  const host = new URL(url).hostname;
  return sites.some((site) => host === site || host.endsWith("." + site));
}

// "ref" matches that parameter, "ref*" every parameter that starts with it.
function isIgnoredParam(part, names) {
  const param = part.split("=")[0].toLowerCase();
  return TRACKING.test(param) || names.some((name) =>
    name.endsWith("*") ? param.startsWith(name.slice(0, -1)) : param === name);
}

// Two addresses with the same key are the same page.
function pageKey(url, { ignoreHash, ignoreSearch, ignoreParams }) {
  const { origin, pathname, search } = new URL(url);
  const query = ignoreSearch
    ? ""
    : search.slice(1).split("&").filter((part) => part && !isIgnoredParam(part, ignoreParams)).join("&");
  const hash = hashOf(url);
  return `${origin}${pathname}?${query}${ignoreHash && !isRoute(hash) ? "" : hash}`;
}

// A Google Docs, Sheets, Slides or Drive file, however its address is written.
function googleFile(url) {
  const { hostname, pathname, searchParams } = new URL(url);
  if (hostname !== "docs.google.com" && hostname !== "drive.google.com") return null;
  // Only plain edit/view addresses: /copy, /export and others do something else.
  const m = pathname.match(
    /^\/(document|spreadsheets|presentation|file)(?:\/u\/\d+)?\/d\/([\w-]{10,})(?:\/(?:edit|view))?\/?$/
  );
  return m && { id: `${m[1]}/${m[2]}`, params: searchParams };
}

function sameGoogleFile(link, open) {
  const a = googleFile(link);
  const b = a && googleFile(open);
  if (!b || a.id !== b.id) return false;
  // A link to a comment needs its own page load to open that comment.
  if (a.params.has("disco")) return false;
  // Docs can have several tabs inside one document.
  const tab = a.params.get("tab");
  return !tab || tab === b.params.get("tab");
}

// The start of an address that a rule such as "github.com/*/*/pull/*" covers,
// or null if the address does not fit the rule.
function coveredByRule(url, rule) {
  const { host, pathname } = new URL(url);
  const [ruleHost, ...pattern] = rule.split("/");
  const path = pathname.split("/").slice(1, pattern.length + 1);
  const fits = host === ruleHost &&
    pattern.every((part, i) => (part === "*" ? path[i] : path[i] === part));
  return fits ? path.join("/") : null;
}

function sameByRule(link, open, rules) {
  return rules.some((rule) => {
    const covered = coveredByRule(link, rule);
    return covered !== null && covered === coveredByRule(open, rule);
  });
}

// Finds the open tab that already shows this link. Exact matches win.
export function findMatch(tabs, link, settings) {
  const address = (tab) => tab.url || tab.pendingUrl;
  const open = tabs.filter((tab) => isWeb(address(tab)));
  const key = pageKey(link, settings);
  return (
    open.find((tab) => address(tab) === link) ||
    open.find((tab) => pageKey(address(tab), settings) === key) ||
    open.find((tab) => sameGoogleFile(link, address(tab))) ||
    open.find((tab) => sameByRule(link, address(tab), settings.pageRules))
  );
}

// The address that moves an open page to the link's position, or undefined if
// there is nowhere to move to. The page only reloads if a rule matched it and
// the position is on another path.
export function jumpTo(open, link) {
  let hash = hashOf(link);
  if (new URL(open).pathname !== new URL(link).pathname && !sameGoogleFile(link, open)) {
    return hash ? link : undefined;
  }
  const gid = googleFile(link)?.params.get("gid");
  if (!hash && gid) hash = `#gid=${gid}`;
  return hash && hash !== hashOf(open) ? noHash(open) + hash : undefined;
}

// Accepts "ref", "ref*", or a pasted "?ref=abc".
export function toParam(line) {
  const name = line.trim().replace(/^[?&]/, "").split("=")[0].toLowerCase();
  return name.replaceAll("*", "") ? name : null;
}

// Accepts "example.com", "*.example.com" or a full address.
export function toHost(line) {
  const text = line.trim().replace(/^\*\./, "");
  if (!text) return null;
  try {
    return new URL(text.includes("://") ? text : "https://" + text).hostname;
  } catch {
    return null;
  }
}

// Accepts "example.com/*/page" or a full address. A rule needs a path.
export function toRule(line) {
  const text = line.trim();
  try {
    const { protocol, host, pathname } = new URL(text.includes("://") ? text : "https://" + text);
    const path = pathname.replace(/\/+$/, "");
    // Some Chrome versions turn a "*" in the host into "%2A".
    return /^https?:$/.test(protocol) && !/[*%]/.test(host) && path ? host + path : null;
  } catch {
    return null;
  }
}
