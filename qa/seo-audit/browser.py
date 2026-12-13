"""Verify navigation, metadata, native reading view and no-script behavior."""

import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BOOK = json.loads((ROOT / "authoring/pages.json").read_text("utf8"))
ORIGIN = "https://kisho.work"
ROUTES = {
    "home": "/",
    "work": "/work",
    "about": "/about",
    "contact": "/contact",
    "process": "/process",
    **{key: "/work/" + key for key in BOOK["en"]["pages"] if "alt" in BOOK["en"]["pages"][key]},
}
READY = """key => window.portfolioEntry?.ready && !portfolioEntry.pending
    && document.body.dataset.page === key && !document.getElementById('studio-loader')"""
META = """() => ({
    lang: document.documentElement.lang,
    canonical: document.querySelector('link[rel="canonical"]').href,
    alternate: Object.fromEntries([...document.querySelectorAll('link[hreflang]')].map(a=>[a.hreflang,a.href])),
    title: document.title,
    description: document.querySelector('meta[name=description]').content,
    social: document.querySelector('meta[property="og:url"]').content,
    schema: JSON.parse(document.getElementById('page-schema').textContent)['@graph'].find(n=>n['@id'].endsWith('#page')),
    heading: document.querySelector('#reading h1').textContent,
    headings: [...document.querySelectorAll('h1')].filter(e=>e.getClientRects().length && !e.closest('[inert],[hidden],[aria-hidden=true]')).map(e=>e.textContent),
    links: Object.fromEntries([...document.querySelectorAll('[data-route]')].map(a=>[a.dataset.route, a.getAttribute('href')])),
})"""
FIT = """() => {
    const targets = [...document.querySelectorAll('#home-control,#open-text,#language-toggle,.portfolio-nav .nav-pill:not([hidden])')];
    const rects = targets.map(el => el.getBoundingClientRect());
    return targets.map((el,i) => {
        const r = rects[i];
        const overlap = rects.some((t,j)=>i!==j && Math.min(r.right,t.right)-Math.max(r.left,t.left)>2 && Math.min(r.bottom,t.bottom)-Math.max(r.top,t.top)>2);
        return (r.width < 1 || r.left < -1 || r.right > innerWidth+1 || overlap || !el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))) ? [el.id,Math.round(r.x),Math.round(r.width)] : null;
    }).filter(Boolean)
}"""


def path_for(lang, key):
    route = ROUTES[key]
    return route if lang == "en" else "/" + lang + route.rstrip("/")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8945")
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--out", type=Path, default=Path(__file__).parent / "screens")
    parser.add_argument("--axe", type=Path)
    parser.add_argument("--sample", action="store_true")
    args = parser.parse_args()
    base = args.url.rstrip("/")
    out = args.out
    out.mkdir(exist_ok=True, parents=True)
    tag = args.engine
    mobile = tag == "webkit"
    viewport = {"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}
    issues = []
    calls = []

    def snap(page, name):
        page.screenshot(path=out / (tag + "-" + name + ".png"), scale="css", animations="disabled")

    def verify(page, lang, key, *, static=False):
        target = path_for(lang, key)
        src = BOOK[lang]["pages"][key]
        if not static:
            page.wait_for_function(READY, arg=key)
        result = page.evaluate(META)
        assert urlsplit(page.url).path == target and result["lang"] == lang, (page.url, lang)
        assert result["canonical"] == result["social"] == result["schema"]["url"] == ORIGIN + target
        assert result["title"] == src["title"] and result["description"] == src["description"]
        assert result["heading"] == src["heading"] and result["schema"]["inLanguage"] == lang
        assert result["alternate"]["x-default"] == ORIGIN + path_for("en", key)
        assert all(result["alternate"][l] == ORIGIN + path_for(l, key) for l in BOOK)
        if static:
            assert page.locator("#reading").is_visible()
            assert not page.locator("#studio-loader").is_visible()
            assert result["headings"] == [src["heading"]]
        else:
            assert all(
                result["links"][k] == path_for(lang, k)
                for k in ("home", "work", "about", "contact", "process")
            )
            if not result["headings"]:
                issues.append(["no visible heading", target])
            assert page.locator("#open-text").inner_text() == BOOK[lang]["read"]
            if "alt" in src:
                image = page.locator(".case-slide:first-child img")
                assert image.get_attribute("alt") == src["alt"][0]
                assert image.evaluate("async el=>{await el.decode();return el.currentSrc.length>0}")
        calls.append(("static" if static else "dynamic", target))

    def capture_reader(page, lang, key):
        page.locator("#open-text").click()
        dialog = page.locator("#text-view[open]")
        dialog.wait_for()
        assert dialog.locator("button").inner_text() == BOOK[lang]["close"]
        assert page.evaluate("document.activeElement===document.querySelector('#text-view button')")
        assert dialog.evaluate("el=>el.scrollWidth<=el.clientWidth+1")
        page.evaluate("document.fonts.ready")
        snap(page, key + "-" + lang + "-reading")
        if args.axe:
            if not page.evaluate("!!window.axe"):
                page.add_script_tag(path=str(args.axe))
            findings = page.evaluate(
                """async()=> (await axe.run(document)).violations.map(v=>[v.id,v.nodes[0].target])"""
            )
            if findings:
                issues.append(["axe", key, findings])
        page.keyboard.press("Escape")
        page.locator("#text-view[open]").wait_for(state="hidden")
        page.wait_for_function("document.activeElement.id==='open-text'", timeout=2500)
        verify(page, lang, key)

    with sync_playwright() as pw:
        browser = getattr(pw, tag).launch(**({"channel": "chrome"} if not mobile else {}))

        def create(scripting=True):
            page = browser.new_page(
                viewport=viewport,
                reduced_motion="reduce",
                java_script_enabled=scripting,
                has_touch=mobile,
                is_mobile=mobile,
                device_scale_factor=2 if mobile else 1,
            )
            page.route("**/_vercel/insights/script.js", lambda route: route.fulfill(body=""))
            page.on("pageerror", lambda e: issues.append(["JS", str(e)[:280]]))
            page.set_default_timeout(12000)
            return page

        # Exercise the same URLs with scripts on and off in separate foreground
        # sessions. Background-tab throttling must not affect navigation timing.
        routes = [key for key in ROUTES if not args.sample or key in {"home", "fkd", "process"}]
        page = create()
        for lang in BOOK:
            for key in routes:
                target = path_for(lang, key)
                page.goto(base + target, wait_until="domcontentloaded")
                verify(page, lang, key)
                if key == "work" or "alt" in BOOK[lang]["pages"][key]:
                    assert page.evaluate("""() => !performance.getEntriesByType('resource').some(
                        r => r.name.includes('/assets/studio/laptop-') ||
                             r.name.includes('/hero/walker/frame-'))"""), target
                if key == "process":
                    panel = page.locator("#studio-process")
                    assert panel.get_attribute("data-visible") == "true"
                    assert not page.evaluate("window.portfolioProcess.getState().entering")
                    assert panel.locator(".process-step-description p").first.is_visible()
                    if lang == "ru":
                        assert page.locator(
                            'link[rel=preload][href="/assets/manrope-cyrillic.woff2"]'
                        ).count()
                        page.evaluate("document.fonts.ready")
                        snap(page, "process-ru")
                if key == "about":
                    assert (
                        page.locator('.about-photo-grid img[src^="/assets/previews/"]').count() == 6
                    )
                    assert not page.locator('.about-photo-grid img[src$=".jpg"]').count()
                if (lang, key) in {
                    ("ro", "fkd"),
                    ("ru", "contact"),
                    ("en", "home"),
                    ("ro", "process"),
                }:
                    capture_reader(page, lang, key)
            print(tag, lang, len(calls), "page checks", flush=True)
        page.close()
        static = create(False)
        for lang in BOOK:
            for key in routes:
                target = path_for(lang, key)
                static.goto(base + target, wait_until="domcontentloaded")
                verify(static, lang, key, static=True)
                if key == "fkd" and lang == "ro":
                    snap(static, "noscript")
            print(tag, lang, len(calls), "page checks including static", flush=True)
        static.close()
        page = create()
        page.goto(base + "/?intro=off", wait_until="domcontentloaded")
        verify(page, "en", "home")
        page.locator("#work-toggle").click()
        verify(page, "en", "work")
        page.locator('[data-case-link="fkd"]').click()
        verify(page, "en", "fkd")
        page.locator("#language-toggle").click()
        page.locator('[data-locale="ro"]').click()
        page.wait_for_function("document.documentElement.lang==='ro'")
        verify(page, "ro", "fkd")
        page.go_back()
        verify(page, "en", "work")
        page.go_forward()
        verify(page, "ro", "fkd")
        page.locator("#nav-contact").click()
        verify(page, "ro", "contact")
        page.reload(wait_until="domcontentloaded")
        verify(page, "ro", "contact")
        page.locator("#home-control").click()
        verify(page, "ro", "home")
        page.goto(base + "/ru/work/fkd", wait_until="domcontentloaded")
        verify(page, "ru", "fkd")
        for w, h in [
            (320, 568),
            (360, 700),
            (390, 844),
            (568, 320),
            (667, 375),
            (844, 390),
            (768, 1024),
            (901, 640),
            (990, 680),
            (1100, 720),
            (1366, 768),
        ]:
            page.set_viewport_size({"width": w, "height": h})
            page.evaluate("document.fonts.ready")
            page.wait_for_timeout(120)
            overlap = page.evaluate(FIT)
            if overlap:
                issues.append(["nav overlap", w, h, overlap])
            if overlap or w in {320, 390, 1366}:
                snap(page, "fkd-" + str(w))
        page.set_viewport_size(viewport)
        page.goto(base + "/work/missing-project", wait_until="domcontentloaded")
        assert page.locator("main h1").text_content() == "404"
        page.locator('a[href="/ro/work"]').click()
        verify(page, "ro", "work")
        # A visitor arriving at Work must still see the entire studio on the first Home click.
        page.locator("#home-control").click()
        verify(page, "ro", "home")
        page.wait_for_function("""() =>
            document.querySelectorAll('.desk-cutout[data-decoded]').length === 9 &&
            [...document.querySelectorAll('.walker-frame')].every(img => img.naturalWidth > 0)""")
        page.close()
        browser.close()
    print(tag, len(calls), "page checks,", len(issues), "issues", flush=True)
    for problem in issues[:16]:
        print(problem)
    if issues:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
