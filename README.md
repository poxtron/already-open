# Already Open

[![CI](https://github.com/poxtron/already-open/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/poxtron/already-open/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/poxtron/already-open)](https://github.com/poxtron/already-open/releases/latest)
[![License: MIT](https://img.shields.io/github/license/poxtron/already-open)](LICENSE)

**Stop collecting duplicate tabs.** When a link from Slack, a terminal, any other app or Chrome itself would open a page you already have open, this extension takes you to that tab instead.

| You click a link that opens in a new tab | Chrome alone | With Already Open |
|---|---|---|
| The page is already open | Opens a second copy | Switches to the open tab |
| The page is open, but the link points to a section or comment | Opens a second copy | Switches to the open tab and jumps there |
| The page is not open | Opens a new tab | Opens a new tab |

## Install

1. Download the `already-open-….zip` file from the [latest release](https://github.com/poxtron/already-open/releases/latest) and unzip it into a folder you will keep.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and choose the folder.

Chrome installs extensions per profile, so repeat this in each profile you use.

## How it behaves

- The duplicate is closed as soon as Chrome reveals its address, normally before the page loads.
- It handles links from other apps, and links in Chrome that open in a new tab. Links that open in the same tab work as usual.
- **Duplicate tab**, reopened tabs and pop-up windows are left alone.
- The open tab is not reloaded, except by some [page rules](#page-rules). If the link points to a section or comment, the tab jumps there.
- Common tracking tags, such as `utm_source` and `fbclid`, are ignored.
- Links to a Google Docs, Sheets, Slides or Drive file find the open file, even if the addresses differ. Links to a comment in a document open normally, so the comment shows.
- Redirects are followed for 10 seconds, so a short link to an open page also switches.
- The toolbar button turns it off and on with one click. While it is off, the button shows **OFF** and all links open as usual.
- It cannot see tabs in other Chrome profiles.

## Settings

It works without any setup. To change something, open `chrome://extensions`, then **Details → Extension options** on Already Open.

| Setting | Default | What it does |
|---|---|---|
| Include links clicked in Chrome | On | Turn it off to only handle links from other apps |
| Ignore the #… part of links | On | Treats `page#one` and `page#two` as the same page |
| Ignore the ?… part of links | Off | Treats `page?a=1` and `page?a=2` as the same page. Many sites, such as YouTube, use this part to choose the page |
| Parameters to ignore | Empty | Ignores only the parameters you list, such as `ref`, or `ref*` for every name starting with `ref` |
| Sites to leave alone | Empty | Links to these sites always open in a new tab |
| Page rules | Empty | Treats all addresses that start the same way as one page. See below |

<img src="docs/settings.png" width="480" alt="The settings page, with three checkboxes and three lists: parameters to ignore, sites to leave alone and page rules">

*The settings page, with a few examples filled in.*

### Page rules

A rule is a site and a path, one per line. Each `*` stands for exactly one part of the path. For example, `github.com/*/*/pull/*` treats a pull request and everything under it, such as `/pull/531/files` and `/pull/531/commits`, as one page. Pull request 532, or one in another repository, is still a different page.

When a rule finds an open tab on another path, the tab is shown as it is. If the link points to a section or comment (`#…`), the tab opens the link's address, so you see that section.

A tab with exactly the linked page is preferred over one found by a rule, and **Sites to leave alone** wins over rules. Subdomains and ports need their own rule.

## Platforms

Works on Linux, macOS and Windows. Every change is tested in Chrome on all three, by starting Chrome again with a link while it is already running.

## Permissions

| Permission | Why |
|---|---|
| `tabs` | Compare the new link with the addresses of open tabs |
| `webNavigation` | Learn the address of a new tab before it loads, and tell links from other apps apart from links clicked in Chrome |
| `storage` | Save your settings on your device |

No network requests, no analytics. See the [privacy policy](PRIVACY.md).

## Development

The tests need Node 22 or newer and have no dependencies. The browser tests run the extension in a real Chrome with throwaway profiles, so your own tabs are not touched.

```bash
npm run test:url       # address matching only, takes a moment
xvfb-run -a npm test   # everything, on Linux without showing windows
npm test               # everything, with visible windows
```

Set `CHROME` to the path of your Chrome if it is not found.

Every pull request is tested on Linux, macOS and Windows. To publish a release, raise `version` in `manifest.json` in your pull request. When it is merged into `main`, the release is created with the zip attached.

## License

[MIT](LICENSE)
