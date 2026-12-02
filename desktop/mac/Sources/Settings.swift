// Settings.swift: constants, the three panel sizes, persisted state (UserDefaults), the page URL and a tiny en/zh string table.
// Spec: R21, design 21.2 / 21.7.
import AppKit

/// The lab, opened in the default browser by "Change Bot…" and the page's "Change bot…".
let LAB_URL = "https://bot-o-lantern.pages.dev/build.html"
/// Shown next to Hide in the page menu and sent in bolDesk.set({hotkey}).
let HOTKEY_LABEL = "⌥⌘B"
/// Custom URL scheme that serves the bundled copy of public/ (bol://app/<path>).
let BOL_SCHEME = "bol"

enum PetSize: String, CaseIterable {
    case s, m, l

    static let standard = PetSize.m

    /// Panel size in points.
    var points: NSSize {
        switch self {
        case .s: return NSSize(width: 200, height: 260)
        case .m: return NSSize(width: 260, height: 340)
        case .l: return NSSize(width: 340, height: 440)
        }
    }
}

enum Settings {
    private static let defaults = UserDefaults.standard
    private enum Key {
        static let code = "code"
        static let size = "size"
        static let originX = "originX"
        static let originY = "originY"
        static let hidden = "hidden"
        static let baseURL = "baseURL"
        static let debugLog = "debugLog"
        static let petFullness = "petFullness"
        static let petMood = "petMood"
        static let petAt = "petAt"
        static let ghostVision = "ghostVision"
        static let lang = "lang"
    }

    /// Interface language of the menus and the page: "en" (default, whatever the system language) or "zh" (only when picked).
    /// Anything else stored reads as "en" (design 30).
    static var lang: String {
        get { normalizedLang(defaults.string(forKey: Key.lang)) }
        set { defaults.set(normalizedLang(newValue), forKey: Key.lang) }
    }

    static func normalizedLang(_ s: String?) -> String { s == "zh" ? "zh" : "en" }

    /// Ghost Vision in the pet (design 25.11). Saved by the page inside its `pet` message; the status menu reads it.
    static var ghostVision: Bool {
        get { defaults.bool(forKey: Key.ghostVision) }
        set { defaults.set(newValue, forKey: Key.ghostVision) }
    }

    // MARK: debug log

    /// True when the user default `debugLog` is true or BOL_DEBUG=1 is in the environment. Off by default.
    static var debugLog: Bool {
        defaults.bool(forKey: Key.debugLog) || ProcessInfo.processInfo.environment["BOL_DEBUG"] == "1"
    }

    // MARK: pet (fullness and mood, 0..100, and the time they were exact in ms since the epoch)

    struct Pet {
        var fullness: Double
        var mood: Double
        var at: Double
    }

    /// Saved pet state, or nil when nothing valid is stored (the page then starts with its own defaults).
    static var pet: Pet? {
        get {
            guard defaults.object(forKey: Key.petAt) != nil else { return nil }
            let p = Pet(fullness: defaults.double(forKey: Key.petFullness), mood: defaults.double(forKey: Key.petMood), at: defaults.double(forKey: Key.petAt))
            return validPet(p)
        }
        set {
            if let p = newValue, let v = validPet(p) {
                defaults.set(v.fullness, forKey: Key.petFullness)
                defaults.set(v.mood, forKey: Key.petMood)
                defaults.set(v.at, forKey: Key.petAt)
            } else {
                defaults.removeObject(forKey: Key.petFullness)
                defaults.removeObject(forKey: Key.petMood)
                defaults.removeObject(forKey: Key.petAt)
            }
        }
    }

    /// Finite numbers only; fullness and mood clamped to 0...100; the time must be positive.
    static func validPet(_ p: Pet) -> Pet? {
        guard p.fullness.isFinite, p.mood.isFinite, p.at.isFinite, p.at > 0 else { return nil }
        return Pet(fullness: min(100, max(0, p.fullness)), mood: min(100, max(0, p.mood)), at: p.at)
    }

    // MARK: bot code

    /// Same rule as the web side (`isDeskCode` in companion-core.js): /^[A-Za-z0-9_-]{1,64}$/.
    static func isValidCode(_ s: String) -> Bool {
        let n = s.unicodeScalars.count
        guard n >= 1 && n <= 64 else { return false }
        return s.unicodeScalars.allSatisfy { u in
            (u.value >= 0x41 && u.value <= 0x5A) || (u.value >= 0x61 && u.value <= 0x7A) ||
                (u.value >= 0x30 && u.value <= 0x39) || u == "-" || u == "_"
        }
    }

    /// Saved bot code, or nil for the default bot.
    static var code: String? {
        get {
            guard let c = defaults.string(forKey: Key.code), isValidCode(c) else { return nil }
            return c
        }
        set {
            if let c = newValue, isValidCode(c) { defaults.set(c, forKey: Key.code) } else { defaults.removeObject(forKey: Key.code) }
        }
    }

    // MARK: size, origin, hidden

    static var size: PetSize {
        get { PetSize(rawValue: defaults.string(forKey: Key.size) ?? "") ?? .standard }
        set { defaults.set(newValue.rawValue, forKey: Key.size) }
    }

    /// Saved bottom-left corner of the panel in AppKit screen coordinates, or nil on first run.
    static var origin: NSPoint? {
        get {
            guard defaults.object(forKey: Key.originX) != nil, defaults.object(forKey: Key.originY) != nil else { return nil }
            let p = NSPoint(x: defaults.double(forKey: Key.originX), y: defaults.double(forKey: Key.originY))
            return p.x.isFinite && p.y.isFinite ? p : nil
        }
        set {
            if let p = newValue {
                defaults.set(Double(p.x), forKey: Key.originX)
                defaults.set(Double(p.y), forKey: Key.originY)
            } else {
                defaults.removeObject(forKey: Key.originX)
                defaults.removeObject(forKey: Key.originY)
            }
        }
    }

    static var hidden: Bool {
        get { defaults.bool(forKey: Key.hidden) }
        set { defaults.set(newValue, forKey: Key.hidden) }
    }

    // MARK: page URL

    /// Dev override: BOL_BASE_URL (environment) or the `baseURL` default, for example http://127.0.0.1:4330/.
    /// Only http and https with a host are accepted. The result always ends with a slash.
    static var baseURL: URL? {
        let raw = ProcessInfo.processInfo.environment["BOL_BASE_URL"] ?? defaults.string(forKey: Key.baseURL)
        guard var s = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty else { return nil }
        if !s.hasSuffix("/") { s += "/" }
        guard let u = URL(string: s), let scheme = u.scheme?.lowercased(), scheme == "http" || scheme == "https", u.host != nil else { return nil }
        return u
    }

    /// companion.html?b=<code>&desk=1&size=<s|m|l>&lang=<en|zh>
    static func pageURL() -> URL {
        let base = baseURL ?? URL(string: "\(BOL_SCHEME)://app/")!
        var comps = URLComponents(url: base.appendingPathComponent("companion.html"), resolvingAgainstBaseURL: false)!
        var items: [URLQueryItem] = []
        if let c = code { items.append(URLQueryItem(name: "b", value: c)) }
        items.append(URLQueryItem(name: "desk", value: "1"))
        items.append(URLQueryItem(name: "size", value: size.rawValue))
        items.append(URLQueryItem(name: "lang", value: L10n.lang))
        comps.queryItems = items
        return comps.url!
    }
}

/// English by default, whatever the system language. Chinese only after the user picks it in the Language menu (Settings.lang).
enum L10n {
    static var lang: String { Settings.lang }
    static var isChinese: Bool { lang == "zh" }

    static func t(_ key: String) -> String {
        (isChinese ? zh[key] : en[key]) ?? en[key] ?? key
    }

    private static let en: [String: String] = [
        "show": "Show Bot",
        "hide": "Hide Bot",
        "pomoStart": "Start Pomodoro",
        "pomoStop": "Stop Pomodoro",
        "ghost": "Ghost Vision",
        "change": "Change Bot…",
        "size": "Size",
        "language": "Language",
        "s": "Small",
        "m": "Medium",
        "l": "Large",
        "login": "Launch at Login",
        "quit": "Quit Bot-o-Lantern",
        "tooltip": "Bot-o-Lantern",
    ]

    private static let zh: [String: String] = [
        "show": "顯示機器人",
        "hide": "隱藏機器人",
        "pomoStart": "開始番茄鐘",
        "pomoStop": "停止番茄鐘",
        "ghost": "幽靈視覺",
        "change": "更換機器人…",
        "size": "大小",
        "language": "語言",
        "s": "小",
        "m": "中",
        "l": "大",
        "login": "開機時啟動",
        "quit": "結束 Bot-o-Lantern",
        "tooltip": "Bot-o-Lantern",
    ]
}
