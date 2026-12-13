"""Crawl the public contract using HTTP, without running any client scripts.

python -X utf8 qa/seo-audit/check.py --url http://127.0.0.1:8945
python -X utf8 qa/seo-audit/check.py --url https://kisho.work --report production.json
"""

import argparse
import concurrent.futures
import json
import re
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib import error, parse, request, robotparser
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[2]
ORIGIN = "https://kisho.work"
COPY = json.loads((ROOT / "authoring/pages.json").read_text("utf8"))
BASES = ("home", "work", "about", "process", "contact")
KEY = next((ROOT / "site").glob("????????????????????????????????.txt")).stem


class Page(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = {}
        self.links = []
        self.hrefs = []
        self.images = {}
        self.titles = []
        self.headings = []
        self.schemas = []
        self.lang = ""
        self.in_text = None
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        item = dict(attrs)
        if tag == "html":
            self.lang = item.get("lang")
        elif tag == "meta":
            key = item.get("name") or item.get("property")
            if key:
                assert key not in self.tags, ("duplicate", key)
                self.tags[key] = item.get("content")
        elif tag == "link":
            self.links.append(item)
        elif tag == "a" and item.get("href"):
            self.hrefs.append(item["href"])
        elif tag == "img":
            assert "alt" in item, item
            if item.get("alt"):
                self.images[item["src"]] = item["alt"]
        elif tag in ("title", "h1") or (
            tag == "script" and item.get("type") == "application/ld+json"
        ):
            self.in_text = tag
            self.text = []

    def handle_data(self, data):
        if self.in_text:
            self.text.append(data)

    def handle_endtag(self, tag):
        if tag == self.in_text:
            value = "".join(self.text).strip()
            if tag == "script":
                self.schemas.append(json.loads(value))
            elif tag == "title":
                self.titles.append(value)
            elif tag == "h1":
                self.headings.append(value)
            self.in_text = None

    def canonical(self):
        items = [link["href"] for link in self.links if link["rel"] == "canonical"]
        assert len(items) == 1, items
        return items[0]


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def route(lang, key):
    prefix = "" if lang == "en" else "/" + lang
    if key == "home":
        return prefix or "/"
    return prefix + ("/" if key in BASES else "/work/") + key


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8945")
    parser.add_argument("--report", type=Path)
    opt = parser.parse_args()
    base = opt.url.rstrip("/")
    problems = []

    def fetch(path, expected=200, method="GET"):
        url = path if path.startswith("http") else base + path
        for attempt in range(3):
            try:
                req = request.Request(
                    url, method=method, headers={"User-Agent": "DumitruPortfolioQA/1.0"}
                )
                try:
                    handlers = [NoRedirect()]
                    if base.startswith("http://127.0.0.1:"):
                        handlers.append(request.ProxyHandler({}))
                    response = request.build_opener(*handlers).open(req, timeout=18)
                except error.HTTPError as ex:
                    response = ex
                with response:
                    body = response.read()
                    if response.status >= 500 and attempt < 2:
                        time.sleep(attempt + 1)
                        continue
                    assert response.status == expected, (
                        method,
                        url,
                        response.status,
                        response.headers.get("location"),
                    )
                    return response.headers, body
            except (TimeoutError, error.URLError, ConnectionError):
                if attempt == 2:
                    raise
                time.sleep(1 + attempt)

    def get(path):
        head, body = fetch(path)
        forbidden = ("noindex", "nofollow", "none")
        assert not any(word in head.get("X-Robots-Tag", "").lower() for word in forbidden), path
        return head, body.decode("utf8")

    def parallel(func, items):
        results = {}
        with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
            jobs = {pool.submit(func, x): x for x in sorted(items)}
            for job in concurrent.futures.as_completed(jobs):
                item = jobs[job]
                try:
                    results[item] = job.result()
                except (AssertionError, KeyError, ValueError, OSError, TypeError) as exc:
                    problems.append([item, repr(exc)[:280]])
        return results

    rules = robotparser.RobotFileParser()
    head, robots = get("/robots.txt")
    assert head.get_content_type() == "text/plain", head.get_content_type()
    rules.parse(robots.splitlines())
    assert rules.site_maps() == [ORIGIN + "/sitemap.xml"], rules.site_maps()
    for agent in ("Googlebot", "Google-InspectionTool", "bingbot"):
        assert rules.can_fetch(agent, ORIGIN + "/sitemap.xml"), agent
    head, xml = get("/sitemap.xml")
    assert "xml" in head.get_content_type(), head.get_content_type()
    sitemap = ElementTree.fromstring(xml)
    assert sitemap.tag == "{http://www.sitemaps.org/schemas/sitemap/0.9}urlset"
    urls = [node.text for node in sitemap.findall("{*}url/{*}loc")]
    pages = {route(l, k): (l, k) for l in COPY for k in COPY[l]["pages"]}
    assert len(set(urls)) == len(urls) == len(pages)
    assert {ORIGIN + path for path in pages} == set(urls), set(urls)
    mapped_images = {
        x.findtext("{*}loc"): [node.text for node in x.findall("{*}image/{*}loc")] for x in sitemap
    }
    assert get("/" + KEY + ".txt")[1].strip() == KEY

    def inspect(path):
        lang, key = pages[path]
        target = ORIGIN + path
        source = COPY[lang]["pages"][key]
        for bot in ("Googlebot", "Google-InspectionTool", "Googlebot-Image", "bingbot"):
            assert rules.can_fetch(bot, target), bot
        head, html = get(path)
        assert head.get_content_type() == "text/html"
        doc = Page(html)
        assert doc.lang == lang and doc.canonical() == target, (doc.lang, doc.canonical())
        assert doc.titles == [source["title"]], doc.titles
        assert doc.headings == [source["heading"]], doc.headings
        assert doc.tags["description"] == source["description"]
        assert not any(
            re.search("noindex|nofollow|none", doc.tags.get(tag, ""), re.IGNORECASE)
            for tag in ("robots", "googlebot", "bingbot")
        )
        alternates = [x for x in doc.links if x.get("rel") == "alternate"]
        assert len(alternates) == 4
        expected = {l: ORIGIN + route(l, key) for l in COPY}
        expected["x-default"] = expected["en"]
        assert {x["hreflang"]: x["href"] for x in alternates} == expected
        assert set(expected.values()) <= set(urls)
        assert doc.tags["og:url"] == target
        assert doc.tags["og:locale"].startswith(lang + "_")
        for fmt in ("og:", "twitter:"):
            assert doc.tags[fmt + "image"] == doc.tags["og:image"]
            assert doc.tags[fmt + "image:alt"] and doc.tags[fmt + "image"].startswith(ORIGIN + "/")
            assert doc.tags[fmt + "title"] == source["title"]
            assert doc.tags[fmt + "description"] == source["description"]
        assert doc.tags["twitter:card"] == "summary_large_image"
        if key == "home":
            assert 'id="studio-loader" data-nosnippet' in html
        else:
            assert 'id="studio-intro-script"' not in html and 'id="studio-loader"' not in html
        if path == "/":
            assert re.fullmatch(r"[\w-]{25,}", doc.tags["google-site-verification"])
        if key == "contact":
            assert any(a.startswith("mailto:") for a in doc.hrefs)
        if key not in BASES:
            assert list(doc.images.values()) == source["alt"], doc.images
            assert set(mapped_images[target]) == {ORIGIN + x for x in doc.images}
            assert any(re.match("https://", url) for url in doc.hrefs)
        for img in mapped_images[target]:
            assert img.startswith(ORIGIN + "/assets/") and rules.can_fetch("Googlebot-Image", img)
        assert len(doc.schemas) == 1 and doc.schemas[0]["@context"] == "https://schema.org"
        by_id = {obj["@id"]: obj for obj in doc.schemas[0]["@graph"]}
        identity = by_id[ORIGIN + "/#dumitru"]
        assert identity["@type"] == "Person" and identity["name"] == "Dumitru"
        assert identity["alternateName"] == "_obllako_" and identity["image"].startswith(ORIGIN)
        website = by_id[ORIGIN + "/#website"]
        assert website["@type"] == "WebSite" and website["alternateName"] == "kisho.work"
        page = by_id[target + "#page"]
        assert page["url"] == target and page["inLanguage"] == lang
        if key == "about":
            assert page["@type"] == "ProfilePage" and page["mainEntity"]["@id"] == identity["@id"]
        if key != "home":
            crumbs = by_id[page["breadcrumb"]["@id"]]["itemListElement"]
            assert [x["position"] for x in crumbs] == list(range(1, len(crumbs) + 1))
            assert crumbs[-1]["item"] == target and crumbs[0]["item"] == ORIGIN + route(
                lang, "home"
            )
            assert all(x["item"] in urls and x["name"] for x in crumbs)
        links = [h for h in doc.hrefs if h.startswith("/") and not h.startswith("/assets/")]
        assert set(links) <= pages.keys(), set(links) - pages.keys()
        assert {route(l, key) for l in COPY} <= set(links)
        return {
            "title": doc.titles[0],
            "description": doc.tags["description"],
            "h1": doc.headings[0],
            "canonical": doc.canonical(),
            "links": sorted(set(links)),
            "image": doc.tags["og:image"],
            "type": page["@type"],
        }

    results = parallel(inspect, pages)
    if len(results) == len(pages):
        for attr in ("title", "description"):
            if len({x[attr] for x in results.values()}) != len(results):
                problems.append(["duplicate", attr])
        seen, pending = set(), {"/"}
        while pending:
            path = pending.pop()
            seen.add(path)
            pending.update(set(results[path]["links"]) - seen)
        if seen != set(pages):
            problems.append(["orphans", sorted(set(pages) - seen)])

    assets = {url for images in mapped_images.values() for url in images}
    assets.update(item["image"] for item in results.values())
    assets.add(ORIGIN + "/assets/favicon.svg")
    assets.add(ORIGIN + "/assets/about/instagram/avatar.jpg")

    def asset(url):
        path = parse.urlsplit(url).path
        head, _ = fetch(path, method="HEAD")
        assert head.get_content_type().startswith("image/"), head.get_content_type()
        if path.endswith(".jpg"):
            assert head.get_content_type() == "image/jpeg"
        assert "noindex" not in head.get("X-Robots-Tag", "")
        return head.get_content_type()

    media = parallel(asset, assets)
    redirects = {
        "/stories": "/work",
        "/stories/fkd": "/work/fkd",
        "/work/despre": "/about",
        "/work/process": "/process",
        "/work/fkd.html": "/work/fkd",
        "/work/fkd/": "/work/fkd",
        "/index.html": "/",
    }
    if base == ORIGIN:
        redirects.update(
            {
                "http://kisho.work/": "/",
                "https://www.kisho.work/": "/",
                "https://www.kisho.work/ro/work/fkd?keep=ok": "/ro/work/fkd?keep=ok",
                "https://dumitru-spatial-portfolio.vercel.app/": "/",
                "https://dumitru-spatial-portfolio.vercel.app/contact": "/contact",
            }
        )

    def redirect(path):
        head, _ = fetch(path, 308)
        target = parse.urljoin(base, head.get("location"))
        assert target == base + redirects[path], (path, target)
        return target

    moved = parallel(redirect, redirects)

    def missing(path):
        _, html = fetch(path, 404)
        doc = Page(html.decode("utf8"))
        assert doc.tags.get("robots") == "noindex" and "/work" in doc.hrefs, path
        return 404

    errors = parallel(
        missing, ["/definitely-no-such-page", "/work/not-a-case", "/ro/work/not-a-case"]
    )

    def legacy(view):
        head, _ = fetch("/?view=" + view, 308)
        dest = parse.urlsplit(parse.urljoin(base, head.get("location")))
        assert dest.path == "/" + view and dest.netloc == parse.urlsplit(base).netloc, dest
        _, html = fetch(dest.path + ("?" + dest.query if dest.query else ""))
        doc = Page(html.decode("utf8"))
        assert doc.canonical() == ORIGIN + "/" + view, doc.canonical()
        return doc.canonical()

    legacy_views = parallel(legacy, BASES[1:])
    report = {
        "host": base,
        "pages": dict(sorted(results.items())),
        "images": dict(sorted(media.items())),
        "redirects": moved,
        "legacy": legacy_views,
        "404": errors,
        "issues": problems,
    }
    print(
        {
            "pages": len(results),
            "images": len(media),
            "redirects": len(moved),
            "legacy": len(legacy_views),
            "404": len(errors),
            "issues": len(problems),
        },
        flush=True,
    )
    for problem in problems[:8]:
        print(*problem)
    if opt.report:
        opt.report.parent.mkdir(parents=True, exist_ok=True)
        opt.report.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf8")
    if problems:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
