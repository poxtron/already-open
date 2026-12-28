# Already Open

[![CI](https://github.com/poxtron/already-open/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/poxtron/already-open/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/poxtron/already-open)](https://github.com/poxtron/already-open/releases/latest)
[![License: MIT](https://img.shields.io/github/license/poxtron/already-open)](LICENSE)

**Stop collecting duplicate tabs.** When you click a link in Slack, a terminal or any other app, and that page is already open in Chrome, this extension takes you to the open tab instead of opening another one.

| You click a link in another app | Chrome alone | With Already Open |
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

- Only links from other apps are affected. Links clicked inside Chrome, bookmarks and typed addresses work as usual.
- Redirects are followed for 10 seconds, so a short link to an open page also switches.
- `page#section` counts as the same page as `page`; the open tab jumps to the section. You can turn this off.
- Other differences in the address, such as `?utm_source=…` or `/files`, count as a different page.
- The open tab is not reloaded.
- It cannot see tabs in other Chrome profiles.

## Settings

It works without any setup. To change something, open `chrome://extensions`, then **Details → Extension options** on Already Open. There are two settings:

- **Ignore the #… part of links:** on by default. Turn it off to treat `page#one` and `page#two` as different pages.
- **Sites to leave alone:** links to these sites always open in a new tab.

<img src="docs/settings.png" width="480" alt="The settings page, with a checkbox for ignoring the # part of links and a text box listing mail.google.com and calendar.google.com as sites to leave alone">

*The settings page, with two example sites filled in.*

## Platforms

Tested on Linux with Chrome 159. macOS and Windows are expected to work but have not been tested: Chromium opens outside links through [the same code](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/ui/startup/startup_browser_creator_impl.cc) on all three and reports them to extensions as [`start_page`](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/extensions/api/web_navigation/web_navigation_api_helpers.cc). Reports are welcome.

## Permissions

| Permission | Why |
|---|---|
| `tabs` | Compare the new link with the addresses of open tabs |
| `webNavigation` | Tell links from other apps apart from links clicked in Chrome |
| `storage` | Save your settings on your device |

No network requests, no analytics. See the [privacy policy](PRIVACY.md).

## Development

The test runs the extension in a real Chrome with a throwaway profile. Needs Node 20.11 or newer.

```bash
xvfb-run -a node test/e2e.mjs   # Linux, without showing windows
node test/e2e.mjs               # with visible windows; set CHROME to your Chrome path if needed
```

Every pull request is tested on Linux, macOS and Windows. To publish a release, raise `version` in `manifest.json` in your pull request. When it is merged into `main` and the tests pass, the release is created with the zip attached.

## License

[MIT](LICENSE)
