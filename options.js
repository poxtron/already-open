const DEFAULTS = { ignoreHash: true, skipSites: [] };
const ignoreHash = document.getElementById("ignoreHash");
const skipSites = document.getElementById("skipSites");
const status = document.getElementById("status");

// Accepts "example.com", "*.example.com" or a full address.
function toHost(line) {
  const text = line.trim().replace(/^\*\./, "");
  if (!text) return null;
  try {
    return new URL(text.includes("://") ? text : "https://" + text).hostname;
  } catch {
    return null;
  }
}

async function save() {
  const sites = [...new Set(skipSites.value.split("\n").map(toHost).filter(Boolean))];
  await chrome.storage.local.set({ ignoreHash: ignoreHash.checked, skipSites: sites });
  status.textContent = "Saved";
  setTimeout(() => { status.textContent = ""; }, 1500);
}

chrome.storage.local.get(DEFAULTS).then((settings) => {
  ignoreHash.checked = settings.ignoreHash;
  skipSites.value = settings.skipSites.join("\n");
});

ignoreHash.addEventListener("change", save);
skipSites.addEventListener("change", save);
