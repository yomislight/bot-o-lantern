// StatusMenu.swift: the 🎃 status bar item and its menu (design 21.7).
import AppKit

protocol StatusMenuActions: AnyObject {
    var petVisible: Bool { get }
    var pomodoroOn: Bool { get }
    var petSize: PetSize { get }
    var launchAtLoginOn: Bool { get }
    var ghostVisionOn: Bool { get }
    func menuToggleVisibility()
    func menuTogglePomodoro()
    func menuToggleGhost()
    func menuChangeBot()
    func menuSetSize(_ size: PetSize)
    func menuToggleLaunchAtLogin()
    func menuQuit()
}

final class StatusMenu: NSObject, NSMenuDelegate {
    private let statusItem: NSStatusItem
    private let menu = NSMenu()
    private weak var actions: StatusMenuActions?

    private let visibilityItem = NSMenuItem()
    private let pomodoroItem = NSMenuItem()
    private let ghostItem = NSMenuItem()
    private let changeItem = NSMenuItem()
    private let sizeItem = NSMenuItem()
    private let loginItem = NSMenuItem()
    private let quitItem = NSMenuItem()
    private var sizeItems: [PetSize: NSMenuItem] = [:]

    init(actions: StatusMenuActions) {
        self.actions = actions
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        super.init()

        statusItem.button?.title = "🎃"
        statusItem.button?.toolTip = L10n.t("tooltip")

        visibilityItem.action = #selector(toggleVisibility)
        visibilityItem.target = self
        visibilityItem.keyEquivalent = "b"
        visibilityItem.keyEquivalentModifierMask = [.option, .command]

        pomodoroItem.action = #selector(togglePomodoro)
        pomodoroItem.target = self

        ghostItem.title = L10n.t("ghost")
        ghostItem.action = #selector(toggleGhost)
        ghostItem.target = self

        changeItem.title = L10n.t("change")
        changeItem.action = #selector(changeBot)
        changeItem.target = self

        sizeItem.title = L10n.t("size")
        let sizeMenu = NSMenu(title: L10n.t("size"))
        for s in PetSize.allCases {
            let mi = NSMenuItem(title: L10n.t(s.rawValue), action: #selector(pickSize(_:)), keyEquivalent: "")
            mi.target = self
            mi.representedObject = s.rawValue
            sizeMenu.addItem(mi)
            sizeItems[s] = mi
        }
        sizeItem.submenu = sizeMenu

        loginItem.title = L10n.t("login")
        loginItem.action = #selector(toggleLogin)
        loginItem.target = self

        quitItem.title = L10n.t("quit")
        quitItem.action = #selector(quit)
        quitItem.target = self
        quitItem.keyEquivalent = "q"

        menu.autoenablesItems = false
        menu.delegate = self
        menu.addItem(visibilityItem)
        menu.addItem(pomodoroItem)
        menu.addItem(ghostItem)
        menu.addItem(.separator())
        menu.addItem(changeItem)
        menu.addItem(sizeItem)
        menu.addItem(loginItem)
        menu.addItem(.separator())
        menu.addItem(quitItem)
        statusItem.menu = menu
        refresh()
    }

    /// Titles and checkmarks follow the app state each time the menu opens.
    func menuNeedsUpdate(_ menu: NSMenu) {
        refresh()
    }

    func refresh() {
        guard let a = actions else { return }
        visibilityItem.title = L10n.t(a.petVisible ? "hide" : "show")
        pomodoroItem.title = L10n.t(a.pomodoroOn ? "pomoStop" : "pomoStart")
        for (s, mi) in sizeItems { mi.state = (s == a.petSize) ? .on : .off }
        loginItem.state = a.launchAtLoginOn ? .on : .off
        ghostItem.state = a.ghostVisionOn ? .on : .off
    }

    @objc private func toggleVisibility() { actions?.menuToggleVisibility() }
    @objc private func togglePomodoro() { actions?.menuTogglePomodoro() }
    @objc private func toggleGhost() { actions?.menuToggleGhost() }
    @objc private func changeBot() { actions?.menuChangeBot() }
    @objc private func pickSize(_ sender: NSMenuItem) {
        if let raw = sender.representedObject as? String, let s = PetSize(rawValue: raw) { actions?.menuSetSize(s) }
    }
    @objc private func toggleLogin() { actions?.menuToggleLaunchAtLogin() }
    @objc private func quit() { actions?.menuQuit() }
}
