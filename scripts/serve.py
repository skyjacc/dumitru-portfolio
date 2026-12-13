import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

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
        super().do_GET()

    def send_head(self):
        # Resolve the same stable paths for GET and HEAD, including when a
        # directory shares its name with a page (work.html + work/fkd.html).
        parsed = urlparse(self.path)
        route = parsed.path
        query = parse_qs(parsed.query)
        destination = {
            "/index.html": "/",
            "/index": "/",
            "/favicon.ico": "/assets/favicon.svg",
            "/work/despre": "/about",
            "/work/process": "/process",
            "/stories/despre": "/about",
            "/stories/process": "/process",
        }.get(route)
        if not destination and route.endswith(".html"):
            destination = route[:-5]
        if route != "/" and route.endswith("/"):
            destination = route.rstrip("/") or "/"
        if not destination and (route == "/stories" or route.startswith("/stories/")):
            destination = "/work" + route[len("/stories") :]
        view = query.get("view", [None])[0]
        if route == "/" and view in {"work", "about", "process", "contact"}:
            destination = "/" + view
        if destination:
            self.send_response(308)
            self.send_header(
                "Location",
                "/" + destination.lstrip("/") + ("?" + parsed.query if parsed.query else ""),
            )
            self.end_headers()
            return None
        if route in {"/", "/ro", "/ru"} and query.get("intro") == ["eye"]:
            self.preview_only = True
        file = Path(self.translate_path(route))
        if route == "/":
            self.path = "/index.html"
        elif not file.suffix and file.with_suffix(".html").is_file() and route != "/404":
            self.path = route + ".html"
        elif not file.is_file() or route == "/404":
            payload = (ROOT / "404.html").read_bytes()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(payload)
            return None
        return super().send_head()

    def end_headers(self):
        if getattr(self, "preview_only", False):
            self.send_header("X-Robots-Tag", "noindex, follow")
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class PreviewServer(ThreadingHTTPServer):
    # Several browser tabs can request the static chunks together. The default
    # backlog of five can refuse connections before a worker accepts them.
    request_queue_size = 128


PreviewServer(("127.0.0.1", int(os.getenv("PORTFOLIO_PORT", "8943"))), Handler).serve_forever()
