# Already Open

A small Chrome extension. When you click a link in another app (Slack, a terminal, your mail client) and that page is already open in Chrome, it switches to that tab instead of opening a duplicate.

![Settings](docs/settings.png)

## Install

1. Download this repository (**Code → Download ZIP**) and unzip it, or clone it.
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

In the settings you can also list sites that should always open in a new tab.

## Platforms

Tested on Linux with Chrome 159. macOS and Windows are expected to work but have not been tested: Chromium opens outside links through [the same code](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/ui/startup/startup_browser_creator_impl.cc) on all three and reports them to extensions as [`start_page`](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/extensions/api/web_navigation/web_navigation_api_helpers.cc). Reports are welcome.

## Permissions

| Permission | Why |
|---|---|
| `tabs` | Compare the new link with the addresses of open tabs |
| `webNavigation` | Tell links from other apps apart from links clicked in Chrome |
| `storage` | Save your settings on your device |

No network requests, no analytics. See the [privacy policy](PRIVACY.md).

## Test

Runs the extension in a real Chrome with a throwaway profile. Needs Node 20.11 or newer.

```bash
xvfb-run -a node test/e2e.mjs   # Linux, without showing windows
node test/e2e.mjs               # with visible windows; set CHROME to your Chrome path if needed
```

## License

[MIT](LICENSE)
