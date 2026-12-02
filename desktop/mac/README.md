# Bot-o-Lantern for Mac (desktop pet)

Your claimed bot, on your desktop: no window frame, no background, always on top, draggable. Click the empty space around it and the click goes to the app underneath.

This is a small native shell (Swift, AppKit and WebKit only) around the same `companion.html` page the lab opens with "Take it home". Spec: `.kiro/specs/bot-workshop/` R21 and design section 21.

**Status:** written without a compiler or a Mac. It has not been built or run yet (task 1i-12).

## Requirements

- macOS 13 or later to run. The page uses an import map, which the system web engine supports from macOS 13.3, so use 13.3 or later in practice.
- Xcode command line tools to build (`xcode-select --install`). No Xcode project, no packages.
- An internet connection: three.js is loaded from its CDN, as on the web pages.

## Build and run

```sh
cd desktop/mac
chmod +x build.sh        # once
./build.sh               # builds build/Bot-o-Lantern.app (arm64 + x86_64, ad-hoc signed) and prints its path
./build.sh --run         # build, then open it
```

`build.sh` works from any folder (`bash desktop/mac/build.sh`). It copies `../../public` into the app, so rebuild after a web change, or use the dev override below.

No Dock icon appears. Look for the 🎃 in the menu bar.

Gatekeeper: the app is signed ad hoc, so a copy that was downloaded or moved from another Mac may need right-click, Open, or `xattr -dr com.apple.quarantine Bot-o-Lantern.app`.

## Use

- **Drag** the bot to move it. A click makes it hop and talk.
- **Toolbar** (appears under the bot when the pointer is on it): Treat (candy), Pet (heart), Trick (wand), and More (pomodoro, size, launch at login, change bot, hide, quit; its first rows are the fullness and mood bars, with the mood face next to "Mood").
- **Ghost Vision** (More menu, or 🎃 menu bar): see through the bot's shell, as on the landing page. It stays on across restarts. The Trick button then skips its own ghost trick.
- **Pet**: treat it (+25 fullness, refused above 90), pet it or stroke its head with the cursor (+15 mood), or press Trick for a random spin, spark, Ghost Vision flash, startle or eye glow (+8 mood, never the same twice in a row). Fullness drops 1 per 6 minutes and mood 1 per 10 (twice as fast while hungry), even while the app is closed. When one is low the bot says so, at most once every 20 minutes.
- **⌥⌘B** hides or shows it from anywhere. No permission prompt.
- **Menu bar 🎃**: Show / Hide Bot, Start / Stop Pomodoro, Change Bot…, Size, Launch at Login, Quit.
- **Change Bot…** opens the lab in your browser. Claim a bot there and use "Open in Mac app" (shown on a Mac) to send it here.
- The bot's eyes follow the cursor anywhere on the screen. Nothing is read from other apps and no accessibility permission is needed.

Sizes: Small 200x260, Medium 260x340 (default), Large 340x440 points. The size, position, bot and hidden state are remembered.

## Links

| Link | What it does |
|---|---|
| `botolantern://bot?b=<code>` | use that build code, reload, show |
| `botolantern://show` | show |
| `botolantern://hide` | hide |
| `botolantern://toggle` | show or hide |

A code must be 1 to 64 characters from `A-Z a-z 0-9 - _`. Anything else is ignored. Try one: `open "botolantern://toggle"`.

## Development

Load the page from a local static server instead of the bundled copy (no rebuild needed):

```sh
cd public && python3 -m http.server 4330        # in one terminal
BOL_BASE_URL=http://127.0.0.1:4330/ build/Bot-o-Lantern.app/Contents/MacOS/Bot-o-Lantern
# or, saved for the app:
defaults write app.botolantern.desk baseURL "http://127.0.0.1:4330/"
defaults delete app.botolantern.desk baseURL     # back to the bundled copy
```

Set `BOL_DEBUG=1` (or `defaults write app.botolantern.desk debugLog -bool true`) to log every message from the page and every toolbar action as `Bot-o-Lantern: msg ...` in Console, and to make the web view inspectable (Safari, Develop menu). Reset the saved state with `defaults delete app.botolantern.desk`.

Try the page in a normal browser: `companion.html?desk=1` shows the transparent page without the native parts, and `&mock=1` adds the menu and logs the messages it would send.

Type-check without building: `xcrun swiftc -typecheck desktop/mac/Sources/*.swift -target arm64-apple-macos13` (a Kiro hook runs this on save).

## Files

```
Sources/AppDelegate.swift   launch, 30 Hz timer (click-through and cursor), hide / show, deep links
Sources/PetPanel.swift      the borderless transparent floating panel and its web view
Sources/WebBridge.swift     messages between the page and the app
Sources/SchemeHandler.swift serves the bundled web files as bol://app/
Sources/StatusMenu.swift    the 🎃 menu
Sources/HotKey.swift        ⌥⌘B (Carbon)
Sources/Settings.swift      saved state, sizes, page URL, en / zh strings
Info.plist  build.sh  build/ (generated, ignored by git)
```

## Known limits

- On macOS 13.0 to 13.2 the page cannot start (no import map support).
- Offline, the window stays empty and click-through; the menu still works.
- Click-through uses a rectangle around the bot, so its transparent corners still catch clicks.
- Launch at Login can be refused for an ad-hoc signed app. The checkmark shows the real status.
