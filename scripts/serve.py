import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent / "site"
STAGED = os.getenv("PORTFOLIO_STAGE")
if STAGED:
    ROOT = Path(STAGED).resolve(strict=True)
    if not (ROOT / "index.html").is_file():
        raise ValueError("PORTFOLIO_STAGE must point at an exported site directory")
CHARACTER_VIEWER = ROOT.parent / "qa" / "resident" / "viewer.js"
LOADER_PREVIEW = ROOT.parent / "qa" / "loader-scene" / "preview.html"
os.chdir(ROOT)


class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        route = urlparse(self.path).path
        if STAGED and route.startswith("/__"):
            self.send_error(404)
            return
        # Development-only UI stays outside the static publication root.
        if route == "/_vercel/insights/script.js":
            self.send_response(204)
            self.end_headers()
            return
        if route in ("/__loader/template", "/__loader/styles.css"):
            css = route.endswith(".css")
            file = (
                LOADER_PREVIEW.with_name("curtain.css")
                if css
                else ROOT.parent / "scripts" / "loader.html"
            )
            payload = file.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/css" if css else "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if route in ("/__loader", "/__loader/"):
            if not LOADER_PREVIEW.is_file():
                self.send_error(404)
                return
            payload = LOADER_PREVIEW.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if route in ("/__character", "/__character/"):
            html = (ROOT / "index.html").read_text(encoding="utf-8")
            html = html.replace("</body>", '<script src="/__character/viewer.js"></script></body>')
            payload = html.encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if route == "/__character/viewer.js":
            if not CHARACTER_VIEWER.is_file():
                self.send_error(404)
                return
            payload = CHARACTER_VIEWER.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/javascript; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return
        if route in ("/work", "/stories") or route.startswith(("/work/", "/stories/")):
            self.path = "/index.html"
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class PreviewServer(ThreadingHTTPServer):
    # Several browser tabs can request the static chunks together. The default
    # backlog of five can refuse connections before a worker accepts them.
    request_queue_size = 128


PreviewServer(("127.0.0.1", int(os.getenv("PORTFOLIO_PORT", "8943"))), Handler).serve_forever()
