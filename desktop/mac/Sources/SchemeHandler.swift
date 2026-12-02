// SchemeHandler.swift: serves the bundled copy of public/ as bol://app/<path> (design 21.1).
// Files are read synchronously on the main thread: they are small, local and memory-mapped, and it avoids any race with stop().
import Foundation
import WebKit

final class SchemeHandler: NSObject, WKURLSchemeHandler {
    /// Contents/Resources/web
    private let root: URL

    init(root: URL) {
        self.root = root.standardizedFileURL
        super.init()
    }

    static let mimeTypes: [String: String] = [
        "html": "text/html; charset=utf-8",
        "js": "text/javascript; charset=utf-8",
        "mjs": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "glb": "model/gltf-binary",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "svg": "image/svg+xml",
        "webp": "image/webp",
        "woff2": "font/woff2",
        "wasm": "application/wasm",
        "ico": "image/x-icon",
        "txt": "text/plain; charset=utf-8",
    ]

    static func mimeType(forExtension ext: String) -> String {
        mimeTypes[ext.lowercased()] ?? "application/octet-stream"
    }

    /// Maps a request path to a file inside `root`. Returns nil for anything that leaves the folder or is not a file.
    func fileURL(forPath rawPath: String) -> URL? {
        var path = rawPath
        if path.isEmpty || path == "/" { path = "/companion.html" }
        let relative = path.hasPrefix("/") ? String(path.dropFirst()) : path
        let file = root.appendingPathComponent(relative).standardizedFileURL
        guard file.path.hasPrefix(root.path + "/") else { return nil }
        var isDir: ObjCBool = false
        guard FileManager.default.fileExists(atPath: file.path, isDirectory: &isDir), !isDir.boolValue else { return nil }
        return file
    }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url else {
            urlSchemeTask.didFailWithError(URLError(.badURL))
            return
        }
        if let file = fileURL(forPath: url.path), let data = try? Data(contentsOf: file, options: .mappedIfSafe) {
            respond(urlSchemeTask, url: url, status: 200, mime: SchemeHandler.mimeType(forExtension: file.pathExtension), data: data)
        } else {
            respond(urlSchemeTask, url: url, status: 404, mime: "text/plain; charset=utf-8", data: Data("Not found".utf8))
        }
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) {
        // Nothing runs asynchronously, so there is nothing to cancel.
    }

    private func respond(_ task: WKURLSchemeTask, url: URL, status: Int, mime: String, data: Data) {
        let headers = [
            "Content-Type": mime,
            "Content-Length": String(data.count),
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "no-cache",
        ]
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: headers) else {
            task.didFailWithError(URLError(.cannotParseResponse))
            return
        }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }
}
