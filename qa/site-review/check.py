"""End-to-end checks for the public entry, native gallery and studio on two browser engines."""

import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

OUT = Path(__file__).parent
ROOT = OUT.parents[1]
KEYS = [
    p
    for p in json.loads((ROOT / "site/portfolio-data.json").read_text("utf8"))["projects"]
    if p.get("portfolioCase")
]


def test(browser, engine, phone, args):
    tag = engine + ("-phone" if phone else "-desktop")
    out = OUT / args.out
    out.mkdir(exist_ok=True, parents=True)
    view = {"width": 390 if phone else 1440, "height": 844 if phone else 900}
    page = browser.new_page(
        viewport=view,
        has_touch=phone,
        is_mobile=phone,
        device_scale_factor=2 if phone else 1,
        reduced_motion="reduce" if args.reduced else "no-preference",
    )
    page.set_default_timeout(12000)
    issues, checks, audits = [], [], {}
    page.on("pageerror", lambda e: issues.append(e.message))
    page.on("response", lambda r: issues.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    page.route("**/_vercel/insights/script.js", lambda route: route.fulfill(body=""))
    # Test the copy action without reading or changing the user's clipboard.
    page.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{
      writeText(value){window.copied=value;return window.deny?Promise.reject(new Error('test')):Promise.resolve()}
    }})""")

    def check(name, value):
        if not value:
            raise AssertionError(tag + " " + name)
        checks.append(name)

    def click(selector):
        item = page.locator(selector).first
        item.tap() if phone else item.click()

    def settle(section):
        page.wait_for_function(
            """mode=>window.portfolioEntry?.mode===mode && !portfolioEntry.pending
          && !portfolioRuntime.moving && !portfolioAbout.getState().transitioning""",
            arg=section,
        )

    def goto(path, section):
        page.goto(args.url.rstrip("/") + path, wait_until="commit")
        settle(section)

    def capture(name, audit=False):
        if not args.images and not (audit and args.axe):
            return
        page.wait_for_timeout(340)
        if args.images:
            page.screenshot(path=out / (tag + "-" + name + ".png"), scale="css")
        if audit and args.axe:
            if not page.evaluate("!!window.axe"):
                page.add_script_tag(path=args.axe)
            results = page.evaluate("""async()=>{const {violations}=await axe.run(document, {
            runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']},
            resultTypes:['violations']});return violations.map(v=>[v.id,v.impact,v.nodes.map(n=>[n.target,n.failureSummary])])}""")
            audits[name] = results
            print(tag, name, "axe", [(r[0], len(r[2])) for r in results], flush=True)

    try:
        goto("/", "home")
        page.wait_for_function(
            "document.querySelector('#studio-home').dataset.paperReveal==='done'"
        )
        page.wait_for_function("window.portfolioLoaderScene?.getState().ready")
        check("intro has handed control back", not page.locator("#studio-loader").count())
        page.wait_for_function("document.querySelectorAll('.desk-cutout[data-decoded]').length===9")
        check("desk visible", page.locator(".desk-cutout[data-decoded]").count() == 9)
        check(
            "no obsolete gallery or early movies",
            page.evaluate(r"""()=>!performance.getEntriesByType('resource')
          .some(r=>/\/_next\/|\.mp4|\/assets\/projects\//.test(r.name))"""),
        )
        capture("home", True)
        click(".desk-notebook")
        settle("process")
        check("five steps", page.locator(".process-step").count() == 5)
        for i in [3, 1, 4, 0]:
            page.locator(".process-step h2 button").nth(i).click()
            check(
                "process step " + str(i),
                page.locator("#studio-process").get_attribute("data-active-step") == str(i),
            )
        check(
            "process stays below the navigation",
            page.evaluate("""() => {
                const desk = document.querySelector('#studio-home');
                const panel = document.querySelector('#studio-process');
                const menu = document.querySelector('.studio-nav');
                return desk.scrollTop === 0 && desk.scrollLeft === 0 &&
                  panel.getBoundingClientRect().top + parseFloat(getComputedStyle(panel).paddingTop)
                    >= menu.getBoundingClientRect().bottom - 1;
            }"""),
        )
        capture("process", True)
        click("#studio-back")
        settle("home")
        click(".phone-trigger")
        settle("about")
        page.wait_for_function("portfolioAbout.getState().view==='profile'")
        capture("about", True)
        click('button[data-photo="1"]')
        page.wait_for_function("portfolioAbout.getState().photo===1")
        click(".about-photo-next")
        check("photo next", page.evaluate("portfolioAbout.getState().photo===2"))
        capture("photo", True)
        page.keyboard.press("Escape")
        page.wait_for_function("portfolioAbout.getState().view==='profile'")
        click(".about-nav-contact")
        settle("about")
        page.wait_for_function("portfolioAbout.getState().view==='contact'")
        check("contact url", page.url.endswith("/contact"))
        email = page.locator(".about-contact-email").get_attribute("href")
        check("email link", email.startswith("mailto:") and "@" in email)
        check(
            "social link",
            page.locator(".about-contact-instagram")
            .get_attribute("href")
            .startswith("https://www.instagram.com/"),
        )
        click(".about-copy-email")
        page.wait_for_function("window.copied")
        check("email clipboard", page.evaluate("window.copied") == email[7:])
        capture("contact", True)
        page.evaluate("window.deny=true")
        click(".about-copy-email")
        page.wait_for_selector("#about-email-address:visible")
        check("copy fallback", page.locator("#about-email-address").input_value() == email[7:])
        page.keyboard.press("Home")
        check("Home in a field edits text", page.evaluate('portfolioEntry.mode==="about"'))
        click("#home-control")
        settle("home")
        for lang in ["ro", "ru", "en"]:
            click("#language-toggle")
            click('#language-options [data-locale="' + lang + '"]')
            page.wait_for_function("lang=>document.documentElement.lang===lang", arg=lang)
            check(
                "locale " + lang, page.evaluate("localStorage.getItem('portfolio.locale')") == lang
            )
            page.wait_for_timeout(400)
            if lang != "en":
                capture("home-" + lang)
        click("#enter-work .desk-cutout")
        settle("work")
        page.wait_for_function(
            "Array.from(document.querySelectorAll('.work-print img')).every(i=>i.naturalWidth)"
        )
        check("six links", page.locator(".work-print").count() == len(KEYS))
        check(
            "laptop sleeps in gallery", page.evaluate("!portfolioLoaderScene.getState().animating")
        )
        capture("work", True)
        print(tag, "home, process, profile, contacts, languages, Work OK", flush=True)
        for project in KEYS:
            key = project["key"]
            link = '[data-case-link="' + key + '"]'
            click(link)
            settle("detail")
            check(key + " route", page.url.endswith("/work/" + key))
            check(key + " title", project["name"] in page.title())
            check(
                key + " external link",
                page.locator("#visit-control").get_attribute("href") == project["externalUrl"],
            )
            check(
                key + " materials",
                page.locator("[data-material]").count() == len(project["images"]),
            )
            for i, source in enumerate(project["images"]):
                if i:
                    click("#next-material")
                page.wait_for_function("index=>portfolioRuntime.materialIndex===index", arg=i)
                page.wait_for_function(
                    """index=>Math.abs(document.querySelector('.case-track').scrollLeft/
                     document.querySelector('.case-track').clientWidth-index)<.02""",
                    arg=i,
                )
                target = ".case-slide:nth-child(" + str(i + 1) + ") "
                if source.endswith(".mp4"):
                    movie = page.locator(target + "video")
                    check(
                        "manual playback " + source,
                        movie.evaluate("v=>v.paused&&!v.autoplay&&v.preload==='none'&&!!v.poster"),
                    )
                    if args.video:
                        movie.evaluate("async v=>{await v.play()}")
                        page.wait_for_function(
                            "s=>document.querySelector(s).currentTime>0.1", arg=target + "video"
                        )
                else:
                    page.wait_for_function(
                        "s=>document.querySelector(s)?.naturalWidth>0", arg=target + "img"
                    )
                    check(
                        "image " + source,
                        page.locator(target + "img").get_attribute("src") == source,
                    )
                check(
                    "current " + key + str(i),
                    page.locator("[data-material][aria-pressed=true]").get_attribute(
                        "data-material"
                    )
                    == str(i),
                )
                check(
                    "no background playback " + key + str(i),
                    page.evaluate(
                        "i=>[...document.querySelectorAll('.case-slide')].every((s,k)=>k===i||s.querySelector('video')?.paused!==false)",
                        i,
                    ),
                )
                if key == "fkd" or i == 0:
                    capture(key + "-" + str(i), key == "fkd" and i == 0)
            click("#next-material")
            page.wait_for_function("portfolioRuntime.materialIndex===0")
            click("#previous-material")
            page.wait_for_function("portfolioRuntime.materialIndex===3")
            click('[data-material="0"]')
            page.wait_for_function("portfolioRuntime.materialIndex===0")
            if key == "fkd":
                click(".case-slide:first-child .case-media")
                page.wait_for_selector("dialog[open]")
                click(".zoom-toggle")
                capture("zoom", True)
                page.keyboard.press("Escape")
                page.wait_for_selector("dialog[open]", state="detached")
                check("Escape closes only zoom", page.evaluate("portfolioEntry.mode==='detail'"))
                page.keyboard.press("ArrowRight")
                page.wait_for_function("history.state.portfolioScene.materialIndex===1")
                page.go_back()
                settle("work")
                page.go_forward()
                settle("detail")
                check("forward restores slide", page.evaluate("portfolioRuntime.materialIndex===1"))
            click("#studio-back")
            settle("work")
            check(key + " return", page.url.endswith("/work"))
            print(tag, key, "OK", flush=True)
        click("#studio-back")
        settle("home")
        for url, mode in [
            ("/work/ora", "detail"),
            ("/stories/szgraph", "detail"),
            ("/?view=contact", "about"),
            ("/?view=process", "process"),
            ("/work", "work"),
        ]:
            goto(url, mode)
            check("direct " + url, page.evaluate("portfolioEntry.mode") == mode)
            if mode == "detail":
                check(
                    "deep link " + url,
                    page.evaluate("portfolioRuntime.focusedKey") == url.split("/")[-1],
                )
                click("#studio-back")
                settle("work")
        check("no script or HTTP errors " + str(issues), not issues)
        print(tag, len(checks), "passed", flush=True)
    except Exception:
        print(tag, "FAILED after", checks[-3:], page.url, issues, flush=True)
        page.screenshot(path=out / (tag + "-error.png"), scale="css", timeout=8000)
        raise
    finally:
        (out / (tag + ".json")).write_text(
            json.dumps(
                {"checks": checks, "issues": issues, "a11y": audits}, indent=2, ensure_ascii=False
            ),
            encoding="utf8",
        )
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8943/")
    parser.add_argument("--out", default="audit")
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--channel")
    parser.add_argument("--phone", action="store_true")
    parser.add_argument("--images", action="store_true")
    parser.add_argument("--reduced", action="store_true")
    parser.add_argument("--video", action="store_true")
    parser.add_argument("--axe", help="Path to a local axe.min.js for additional checks")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch(channel=args.channel)
        try:
            test(browser, args.engine, args.phone, args)
        finally:
            browser.close()
