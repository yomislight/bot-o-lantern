// PetPanel.swift: the borderless, transparent, always-on-top panel and the transparent web view inside it (design 21.2).
import AppKit
import WebKit

/// The first click must reach the page even though the app is never active, and the page draws its own menu.
final class PetWebView: WKWebView {
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        super.willOpenMenu(menu, with: event)
        menu.removeAllItems()
    }
}

final class PetPanel: NSPanel {
    let webView: PetWebView

    init(size: PetSize, configuration: WKWebViewConfiguration) {
        let rect = NSRect(origin: .zero, size: size.points)
        webView = PetWebView(frame: rect, configuration: configuration)
        super.init(contentRect: rect, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)

        isFloatingPanel = true
        level = .floating
        collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .stationary]
        backgroundColor = .clear
        isOpaque = false
        hasShadow = false
        hidesOnDeactivate = false
        becomesKeyOnlyIfNeeded = false // a click on the page makes the panel key (see sendEvent); with true AppKit would never do it
        isReleasedWhenClosed = false
        isMovable = false // the page drags the window itself (drag messages)
        animationBehavior = .none

        // Transparent web view: no white page background, no under-page colour.
        webView.setValue(false, forKey: "drawsBackground")
        webView.underPageBackgroundColor = .clear
        webView.autoresizingMask = [.width, .height]
        contentView = webView
    }

    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }

    /// The panel never becomes key by itself (nonactivating, and the app is never active), so WebKit would treat every mouse down
    /// as the click that activates the window and swallow the page's `click`. Make it key on a left or right mouse down, before the
    /// page sees the event. For a nonactivating panel this does not activate the app. Never on hover: that would steal typing focus.
    /// The panel resigns key normally when the user clicks elsewhere.
    override func sendEvent(_ event: NSEvent) {
        if (event.type == .leftMouseDown || event.type == .rightMouseDown) && !isKeyWindow {
            makeKey()
        }
        super.sendEvent(event)
    }

    // MARK: size and position

    /// Resizes the panel and keeps its bottom centre where it was.
    func apply(size: PetSize) {
        let old = frame
        let s = size.points
        setFrame(NSRect(x: old.midX - s.width / 2, y: old.minY, width: s.width, height: s.height), display: true)
    }

    /// First run: bottom-right corner of the main screen's visible frame, 24 pt in.
    static func defaultOrigin(for size: PetSize) -> NSPoint {
        let v = (NSScreen.main ?? NSScreen.screens.first)?.visibleFrame ?? NSRect(x: 100, y: 100, width: 1000, height: 700)
        return NSPoint(x: v.maxX - size.points.width - 24, y: v.minY + 24)
    }

    /// If less than half of the panel lies on one screen, move it fully into the visible frame of the screen it overlaps most
    /// (or the main screen). Returns true when it moved.
    @discardableResult
    func keepOnScreen() -> Bool {
        let screens = NSScreen.screens
        guard !screens.isEmpty else { return false }
        let f = frame
        var best: NSScreen?
        var bestArea: CGFloat = 0
        for s in screens {
            let i = s.visibleFrame.intersection(f)
            if i.isNull || i.isEmpty { continue }
            let a = i.width * i.height
            if a > bestArea { bestArea = a; best = s }
        }
        if bestArea >= f.width * f.height * 0.5 { return false }
        let target = (best ?? NSScreen.main ?? screens[0]).visibleFrame
        let x = max(target.minX, min(f.origin.x, target.maxX - f.width))
        let y = max(target.minY, min(f.origin.y, target.maxY - f.height))
        setFrameOrigin(NSPoint(x: x, y: y))
        return true
    }
}
