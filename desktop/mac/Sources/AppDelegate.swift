// AppDelegate.swift: launch, the 30 Hz click-through and cursor timer, hide / show, persistence glue (design 21.1, 21.4, 21.7).
// The rest of the delegate (bridge messages, menu actions, deep links) is in extensions below.
import AppKit
import ServiceManagement
import WebKit

@main
final class AppDelegate: NSObject, NSApplicationDelegate {
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory) // no Dock icon (Info.plist has LSUIElement too)
        app.run()
    }

    /// Extra margin around every hit rectangle, in points.
    static let hitMargin: CGFloat = 6

    fileprivate var panel: PetPanel!
    fileprivate let bridge = WebBridge()
    fileprivate var statusMenu: StatusMenu?
    fileprivate var hotKey: HotKey?
    fileprivate var timer: Timer?

    fileprivate var hitRects: [CGRect] = []
    fileprivate var pageReady = false
    fileprivate var lastRel: CGPoint?
    fileprivate var pomodoro = false

    fileprivate var launched = false
    fileprivate var pendingURLs: [URL] = []

    fileprivate var dragging = false
    fileprivate var dragPointer0 = CGPoint.zero
    fileprivate var dragOrigin0 = NSPoint.zero

    // MARK: lifecycle

    func applicationDidFinishLaunching(_ notification: Notification) {
        let configuration = WKWebViewConfiguration()
        let webRoot = Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true) ?? URL(fileURLWithPath: "/nonexistent")
        configuration.setURLSchemeHandler(SchemeHandler(root: webRoot), forURLScheme: BOL_SCHEME)
        configuration.userContentController.add(WeakScriptHandler(bridge), name: WebBridge.handlerName)

        let size = Settings.size
        panel = PetPanel(size: size, configuration: configuration)
        bridge.webView = panel.webView
        bridge.delegate = self
        panel.webView.navigationDelegate = bridge
        if #available(macOS 13.3, *), Settings.debugLog {
            panel.webView.isInspectable = true // Safari > Develop > this Mac > Bot-o-Lantern
        }

        panel.setFrameOrigin(Settings.origin ?? PetPanel.defaultOrigin(for: size))
        panel.keepOnScreen()
        Settings.origin = panel.frame.origin

        statusMenu = StatusMenu(actions: self)
        hotKey = HotKey.optionCommandB { [weak self] in self?.toggle() }
        if hotKey == nil { NSLog("Bot-o-Lantern: could not register \(HOTKEY_LABEL); the status menu still works") }

        reloadPage()
        if !Settings.hidden { show() }

        let t = Timer(timeInterval: 1.0 / 30.0, target: self, selector: #selector(tick), userInfo: nil, repeats: true)
        RunLoop.main.add(t, forMode: .common)
        timer = t
        NotificationCenter.default.addObserver(self, selector: #selector(screensChanged), name: NSApplication.didChangeScreenParametersNotification, object: nil)

        launched = true
        let queued = pendingURLs
        pendingURLs = []
        queued.forEach { handle($0) }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false }

    /// Opening the app again (Finder, Spotlight) brings a hidden bot back.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if launched { show() }
        return true
    }

    func applicationWillTerminate(_ notification: Notification) {
        if let p = panel { Settings.origin = p.frame.origin }
    }

    // MARK: show, hide, reload

    func show() {
        panel.orderFrontRegardless()
        Settings.hidden = false
        statusMenu?.refresh()
    }

    func hide() {
        dragging = false
        panel.orderOut(nil)
        Settings.hidden = true
        statusMenu?.refresh()
    }

    func toggle() {
        if panel.isVisible { hide() } else { show() }
    }

    /// Loads companion.html?b=<code>&desk=1&size=..&lang=.. from bol://app/ (or the dev base URL).
    func reloadPage() {
        pageReady = false
        lastRel = nil
        pomodoro = false
        panel.webView.load(URLRequest(url: Settings.pageURL(), cachePolicy: .reloadIgnoringLocalCacheData))
    }

    /// Pushes the native state to the page: bolDesk.set({size, login, hotkey, native}).
    func pushState() {
        var state: [String: Any] = [
            "size": Settings.size.rawValue,
            "login": launchAtLoginOn,
            "hotkey": HOTKEY_LABEL,
            "native": true,
            "debug": Settings.debugLog,
        ]
        if let p = Settings.pet { state["pet"] = ["fullness": p.fullness, "mood": p.mood, "at": p.at, "ghost": Settings.ghostVision] as [String: Any] }
        bridge.send(set: state)
    }

    // MARK: 30 Hz timer: click-through and the cursor for the eyes

    @objc fileprivate func tick() {
        guard panel.isVisible else { return }
        let m = NSEvent.mouseLocation // AppKit screen space, origin bottom-left; needs no permission
        let f = panel.frame
        // window-relative CSS px: x right, y down (AppKit's y is up, so measure from the top edge)
        let rel = CGPoint(x: ((m.x - f.minX) * 2).rounded() / 2, y: ((f.maxY - m.y) * 2).rounded() / 2)

        let margin = AppDelegate.hitMargin
        let over = dragging || hitRects.contains { $0.insetBy(dx: -margin, dy: -margin).contains(rel) }
        if panel.ignoresMouseEvents == over { panel.ignoresMouseEvents = !over }

        if pageReady, lastRel != rel {
            lastRel = rel
            bridge.sendPointer(x: Double(rel.x), y: Double(rel.y))
        }
    }

    @objc fileprivate func screensChanged() {
        if panel.keepOnScreen() { Settings.origin = panel.frame.origin }
    }
}

// MARK: messages from the page (design 21.3)

extension AppDelegate: WebBridgeDelegate {
    func bridgeReady() {
        pageReady = true
        lastRel = nil // send the cursor again on the next tick
        pushState()
    }

    /// Keeps the grab point under the cursor with the DELTA of the screen coordinates (design 21.5): WebKit's screenY grows
    /// downward and AppKit's y grows upward, so only the vertical delta flips sign and no screen height is needed.
    func bridgeDrag(phase: String, sx: Double, sy: Double) {
        switch phase {
        case "start":
            dragging = true
            dragPointer0 = CGPoint(x: sx, y: sy)
            dragOrigin0 = panel.frame.origin
            panel.ignoresMouseEvents = false
        case "move":
            guard dragging else { return }
            panel.setFrameOrigin(NSPoint(x: dragOrigin0.x + (sx - dragPointer0.x), y: dragOrigin0.y - (sy - dragPointer0.y)))
        default: // end
            guard dragging else { return }
            dragging = false
            panel.keepOnScreen()
            Settings.origin = panel.frame.origin
        }
    }

    func bridgeHit(_ rects: [CGRect]) { hitRects = rects }
    func bridgeHide() { hide() }
    func bridgeQuit() { NSApp.terminate(nil) }
    func bridgeSize(_ size: PetSize) { applySize(size) }
    func bridgeLogin(_ on: Bool) { setLaunchAtLogin(on) }
    func bridgeOpenLab() { openLab() }

    func bridgePomo(_ on: Bool) {
        pomodoro = on
        statusMenu?.refresh()
    }

    /// The page's pet state after every feed or pet (design 21.14); sent back in pushState after the next ready.
    func bridgePet(fullness: Double, mood: Double, at: Double, ghost: Bool?) {
        Settings.pet = Settings.Pet(fullness: fullness, mood: mood, at: at)
        if let g = ghost { Settings.ghostVision = g } // the Ghost Vision choice rides on the pet message (design 25.11)
        statusMenu?.refresh()
    }

    func bridgeNeedsReload() { reloadPage() }
}

// MARK: actions shared by the status menu and the page

extension AppDelegate {
    func applySize(_ size: PetSize) {
        Settings.size = size
        panel.apply(size: size)
        panel.keepOnScreen()
        Settings.origin = panel.frame.origin
        statusMenu?.refresh()
        pushState()
    }

    var launchAtLoginOn: Bool { SMAppService.mainApp.status == .enabled }

    /// An ad-hoc signed app can be refused; the error is logged and the page gets the real status back.
    func setLaunchAtLogin(_ on: Bool) {
        do {
            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
        } catch {
            NSLog("Bot-o-Lantern: launch at login failed: \(error.localizedDescription)")
        }
        statusMenu?.refresh()
        pushState()
    }

    func openLab() {
        if let url = URL(string: LAB_URL) { NSWorkspace.shared.open(url) }
    }
}

extension AppDelegate: StatusMenuActions {
    var petVisible: Bool { panel?.isVisible ?? false }
    var pomodoroOn: Bool { pomodoro }
    var petSize: PetSize { Settings.size }

    func menuToggleVisibility() { toggle() }
    func menuTogglePomodoro() { bridge.sendPomodoro(!pomodoro) } // the page answers with a `pomo` message
    var ghostVisionOn: Bool { Settings.ghostVision }
    /// The page applies it and posts the usual `pet` message, which updates Settings.ghostVision (and then the checkmark).
    func menuToggleGhost() { bridge.send(set: ["ghost": !Settings.ghostVision]) }
    func menuChangeBot() { openLab() }
    func menuSetSize(_ size: PetSize) { applySize(size) }
    var appLanguage: String { Settings.lang }
    /// Saves the language, retitles the native menu and reloads the page with the new `lang` (design 30).
    /// The reload stops a running pomodoro; the page forgets it, so `pomodoro` is reset by reloadPage().
    func menuSetLanguage(_ lang: String) {
        let next = Settings.normalizedLang(lang)
        guard next != Settings.lang else { return }
        Settings.lang = next
        reloadPage()
        statusMenu?.refresh()
    }
    func menuToggleLaunchAtLogin() { setLaunchAtLogin(!launchAtLoginOn) }
    func menuQuit() { NSApp.terminate(nil) }
}

// MARK: deep links: botolantern://bot?b=<code>, show, hide, toggle (design 21.7)

extension AppDelegate {
    func application(_ application: NSApplication, open urls: [URL]) {
        if !launched {
            pendingURLs.append(contentsOf: urls) // the URL that launched the app can arrive before applicationDidFinishLaunching ends
            return
        }
        urls.forEach { handle($0) }
    }

    func handle(_ url: URL) {
        guard url.scheme?.lowercased() == "botolantern" else { return }
        switch url.host?.lowercased() ?? "" {
        case "bot":
            let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems
            guard let code = items?.first(where: { $0.name == "b" })?.value, Settings.isValidCode(code) else { return }
            Settings.code = code
            reloadPage()
            show()
        case "show": show()
        case "hide": hide()
        case "toggle": toggle()
        default: break
        }
    }
}
