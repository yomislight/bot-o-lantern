// WebBridge.swift: the "bol" script message handler (JS to native) and the evaluateJavaScript calls (native to JS).
// Message table: design 21.3. Add a message there, here and in public/companion-desk.js together.
import AppKit
import WebKit

protocol WebBridgeDelegate: AnyObject {
    func bridgeReady()
    func bridgeDrag(phase: String, sx: Double, sy: Double)
    func bridgeHit(_ rects: [CGRect])
    func bridgeHide()
    func bridgeQuit()
    func bridgeSize(_ size: PetSize)
    func bridgeLogin(_ on: Bool)
    func bridgeOpenLab()
    func bridgePomo(_ on: Bool)
    func bridgePet(fullness: Double, mood: Double, at: Double, ghost: Bool?)
    func bridgeNeedsReload()
}

final class WebBridge: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let handlerName = "bol"

    weak var delegate: WebBridgeDelegate?
    weak var webView: WKWebView?

    // MARK: JS to native

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == WebBridge.handlerName,
              let body = message.body as? [String: Any],
              let type = body["type"] as? String else { return }
        if Settings.debugLog { NSLog("Bot-o-Lantern: msg %@", String(describing: body)) } // every message, on purpose chatty
        switch type {
        case "ready":
            delegate?.bridgeReady()
        case "drag":
            guard let phase = body["phase"] as? String, ["start", "move", "end"].contains(phase),
                  let sx = number(body["sx"]), let sy = number(body["sy"]) else { return }
            delegate?.bridgeDrag(phase: phase, sx: sx, sy: sy)
        case "hit":
            delegate?.bridgeHit(rects(body["rects"]))
        case "hide":
            delegate?.bridgeHide()
        case "quit":
            delegate?.bridgeQuit()
        case "size":
            if let s = body["size"] as? String, let size = PetSize(rawValue: s) { delegate?.bridgeSize(size) }
        case "login":
            if let on = (body["on"] as? NSNumber)?.boolValue { delegate?.bridgeLogin(on) }
        case "openLab":
            delegate?.bridgeOpenLab()
        case "pomo":
            if let on = (body["on"] as? NSNumber)?.boolValue { delegate?.bridgePomo(on) }
        case "pet":
            guard let f = number(body["fullness"]), let m = number(body["mood"]), let at = (body["at"] as? NSNumber)?.doubleValue else { return }
            delegate?.bridgePet(fullness: f, mood: m, at: at, ghost: (body["ghost"] as? NSNumber)?.boolValue)
        case "log":
            break // already logged above when debug is on; the page only sends it then
        default:
            break // unknown message types are ignored
        }
    }

    private func number(_ v: Any?) -> Double? {
        guard let d = (v as? NSNumber)?.doubleValue, d.isFinite, abs(d) < 1_000_000 else { return nil }
        return d
    }

    /// Accepts at most 16 rectangles with finite numbers and a positive size.
    private func rects(_ v: Any?) -> [CGRect] {
        guard let list = v as? [[String: Any]] else { return [] }
        var out: [CGRect] = []
        for item in list.prefix(16) {
            guard let x = number(item["x"]), let y = number(item["y"]), let w = number(item["w"]), let h = number(item["h"]), w > 0, h > 0 else { continue }
            out.append(CGRect(x: x, y: y, width: w, height: h))
        }
        return out
    }

    // MARK: native to JS (all calls are no-ops while window.bolDesk does not exist yet)

    /// bolDesk.set({size, login, hotkey, native}); any subset of keys.
    func send(set values: [String: Any]) {
        guard JSONSerialization.isValidJSONObject(values),
              let data = try? JSONSerialization.data(withJSONObject: values),
              let json = String(data: data, encoding: .utf8) else { return }
        run("window.bolDesk && window.bolDesk.set(\(json))")
    }

    /// bolDesk.pointer(x, y): window-relative CSS px, y down, may lie outside the window.
    func sendPointer(x: Double, y: Double) {
        run(String(format: "window.bolDesk && window.bolDesk.pointer(%.1f, %.1f)", x, y))
    }

    /// bolDesk.pomodoro(on)
    func sendPomodoro(_ on: Bool) {
        run("window.bolDesk && window.bolDesk.pomodoro(\(on ? "true" : "false"))")
    }

    private func run(_ js: String) {
        webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    // MARK: navigation: the page stays on bol://app/ (or the dev base URL); other links open in the browser

    private func isOwnPage(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else { return false }
        if scheme == BOL_SCHEME || scheme == "about" { return true }
        if let base = Settings.baseURL, scheme == base.scheme?.lowercased(), url.host == base.host, url.port == base.port { return true }
        return false
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else {
            decisionHandler(.cancel)
            return
        }
        if isOwnPage(url) {
            decisionHandler(.allow)
            return
        }
        if navigationAction.navigationType == .linkActivated, let s = url.scheme?.lowercased(), s == "https" || s == "http" {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        delegate?.bridgeNeedsReload()
    }
}

/// WKUserContentController keeps its handlers alive. This wrapper holds the bridge weakly, so the web view does not retain it.
final class WeakScriptHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
