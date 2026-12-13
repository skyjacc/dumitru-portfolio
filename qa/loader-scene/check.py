"""Exercise the actual production entry, including slow and failed requests."""

import argparse
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

OUT = Path(__file__).parent
HOME = "window.portfolioEntry?.ready && !portfolioEntry.pending && portfolioEntry.mode==='home'"
EYE = "#studio-loader[data-preview] canvas"
# Inspect the actual bitmap so that a successful load with a blank canvas is a failure.
PIXELS = """(c) => {
  const w=c.width,h=c.height, px=c.getContext('2d').getImageData(0,0,w,h).data;
  const bins=new Float32Array(150);
  let lit=0,red=0,pupil=0,moment=0;
  // Average the original pixels per column. Canvas downscaling filters differ by engine.
  for(let y=Math.floor(h*.43);y<h*.57;y++){
    for(let x=0;x<w;x++){
      const i=(y*w+x)*4;
      if(px[i]>82)lit++;
      if(px[i]>55&&px[i]>px[i+1]*1.6)red++;
      bins[Math.floor(x*150/w)]+=px[i];
    }
  }
  for(let col=35;col<115;col++){
    if(bins[col]*150/(w*h*.14)<28){pupil++;moment+=col;}
  }
  return {red,lit,center:moment/pupil/150,width:w,size:w*h*.14}
}"""


def run(browser, options):
    base = options.url.rstrip("/")
    checks, errors = [], []

    def check(title, ok):
        assert ok, title
        checks.append(title)

    def visit(
        path="/",
        *,
        phone=False,
        lang="en",
        contrast=False,
        reduced=False,
        missing=None,
        stall=None,
        no_canvas=False,
        no_js=False,
    ):
        page = browser.new_page(
            viewport={"width": 390, "height": 844} if phone else {"width": 1366, "height": 800},
            is_mobile=phone,
            has_touch=phone,
            device_scale_factor=2 if phone else 1,
            reduced_motion="reduce" if reduced else "no-preference",
            forced_colors="active" if contrast else "none",
            java_script_enabled=not no_js,
        )
        page.set_default_timeout(16000)
        page.route("**/_vercel/insights/script.js", lambda route: route.fulfill(body=""))
        page.add_init_script(f"localStorage.setItem('portfolio.locale', '{lang}')")
        page.add_init_script("""window.handoffs=[];
          addEventListener('portfolio:loaderhandoff', e => handoffs.push(e.detail.reason));
          addEventListener('DOMContentLoaded',()=>window.seen=document.querySelector('#studio-loader canvas')?.width);
        """)
        if no_canvas:
            page.add_init_script("HTMLCanvasElement.prototype.getContext = () => null")
        if missing:
            page.route("**/" + missing, lambda route: route.abort())
        if stall:
            page.route("**/" + stall, lambda route: None)
        if not (missing or stall or no_canvas):
            page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(base + path, wait_until="commit")
        return page

    def handoff(page, reason):
        page.wait_for_function(HOME)
        check("one handoff " + reason, page.evaluate("handoffs") == [reason])
        check(
            "intro released " + reason,
            page.evaluate(
                "!window.portfolioIntro && !document.querySelector('#studio-loader') && !document.querySelector('#studio-home').inert"
            ),
        )
        check("work accessible " + reason, page.locator("#work-toggle").is_visible())

    def preview(page, tag):
        canvas = page.locator(EYE)
        canvas.wait_for()
        page.wait_for_function("document.querySelector('#studio-loader canvas')?.width>320")
        # The preview can appear while one of the cutouts is still decoding.
        # Wait for progress to finish independently from the eye animation.
        page.wait_for_function(
            """() => {
                const progress = document.querySelector('#studio-loader progress');
                return progress && progress.max > 3 && progress.value === progress.max;
            }""",
            timeout=5000,
        )
        page.wait_for_timeout(440)
        info = canvas.evaluate(PIXELS)
        check("eye drawn " + tag, info["red"] > 100 and info["lit"] / info["size"] > 0.02)
        check(
            "progress complete " + tag,
            page.locator("#studio-loader progress").evaluate("p=>p.max>3 && p.value===p.max"),
        )
        check("desk inert " + tag, page.locator("#studio-home").evaluate("e=>e.inert"))
        check("preview URL preserved " + tag, "intro=eye" in page.url)
        page.keyboard.press("Tab")
        check(
            "only entry button reachable " + tag,
            page.locator("#studio-loader button").evaluate("e=>e===document.activeElement"),
        )
        if options.output:
            page.screenshot(path=options.output / (tag + ".png"), scale="css")
        return canvas

    p = visit()
    p.wait_for_selector("#studio-loader canvas", state="attached")
    p.wait_for_function("document.querySelector('#studio-loader canvas')?.width>320")
    check("skip shown at start", p.locator("#studio-loader button").is_visible())
    if options.output:
        p.wait_for_timeout(510)
        p.screenshot(path=options.output / "entrance.png", scale="css")
    handoff(p, "blink")
    p.reload(wait_until="commit")
    p.wait_for_selector("#studio-loader button")
    p.keyboard.press("Escape")
    handoff(p, "skip")
    p.close()

    p = visit("/?intro=eye")
    canvas = preview(p, "desktop")
    p.mouse.move(155, 388)
    p.wait_for_timeout(500)
    left = canvas.evaluate(PIXELS)
    p.mouse.move(1200, 420)
    p.wait_for_timeout(500)
    right = canvas.evaluate(PIXELS)
    check(
        f"pupil follows mouse ({left['center']:.3f} → {right['center']:.3f})",
        right["center"] - left["center"] > 0.165,
    )
    if options.axe:
        p.add_script_tag(path=options.axe)
        a11y = p.evaluate("""async()=> (await axe.run(document, {runOnly:{type:'tag',
          values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)])""")
        check("preview WCAG checks " + str(a11y), not a11y)
    if options.watchdog:
        p.wait_for_timeout(8200)
        check(
            "preview outlives watchdog",
            canvas.is_visible() and not p.locator("#entry-recovery").count(),
        )
    p.keyboard.press("Enter")
    handoff(p, "skip")
    check("preview cleared", p.url == base + "/")
    p.close()

    p = visit("/ro?intro=eye", phone=True, lang="ro")
    canvas = preview(p, "mobile")
    check("Romanian prompt", "Intră în studio" in p.locator("#studio-loader button").inner_text())
    p.touchscreen.tap(26, 422)
    p.wait_for_timeout(480)
    left = canvas.evaluate(PIXELS)
    p.touchscreen.tap(364, 400)
    p.wait_for_timeout(480)
    right = canvas.evaluate(PIXELS)
    check(
        f"gaze responds to touch ({left['center']:.3f} → {right['center']:.3f})",
        right["center"] - left["center"] > 0.16,
    )
    p.set_viewport_size({"width": 844, "height": 390})
    p.wait_for_function(
        "document.querySelector('#studio-loader canvas').width!==" + str(right["width"])
    )
    check("redraw after rotation", canvas.evaluate(PIXELS)["red"] > 100)
    p.locator("#studio-loader button").tap()
    handoff(p, "skip")
    p.close()

    p = visit("/ru?intro=eye", reduced=True, lang="ru", contrast=options.engine == "chromium")
    canvas = preview(p, "reduced")
    before = canvas.evaluate(PIXELS)
    p.mouse.move(19, 31)
    p.wait_for_timeout(420)
    check("reduced motion is static", before == canvas.evaluate(PIXELS))
    check("Russian prompt", "Войти" in p.locator("#studio-loader button").inner_text())
    p.keyboard.press("Space")
    handoff(p, "skip")
    p.close()

    for params, reason in [
        ({"reduced": True}, "reduced"),
        ({"no_canvas": True}, "ready"),
        ({"path": "/?intro=off"}, "direct"),
        ({"missing": "loader-scene.js"}, "blink"),
        ({"stall": "assets/studio/laptop-*.webp"}, "blink"),
    ]:
        p = visit(**params)
        handoff(p, reason)
        p.close()
    p = visit("/work/fkd")
    p.wait_for_function("window.portfolioEntry?.mode==='detail'&&!portfolioEntry.pending")
    check("project bypasses intro", p.evaluate("!window.seen && handoffs[0]==='direct'"))
    p.close()
    p = visit(no_js=True)
    p.wait_for_selector("#reading")
    check(
        "no JavaScript",
        not p.locator("#studio-loader").is_visible()
        and p.locator("#reading [data-index-work] a").count() == 6,
    )
    p.close()
    failures = [{"missing": "entry-flow.js"}]
    if options.watchdog:
        failures.append({"stall": "work-gallery.js"})
    for fail in failures:
        p = visit(**fail)
        p.wait_for_selector("#entry-recovery")
        check(
            "readable page " + str(fail),
            p.locator("body > #reading h1").is_visible()
            and p.locator("body > #reading [data-index-work] a:visible").count() == 6,
        )
        check(
            "recovery gets focus " + str(fail),
            p.locator("#entry-recovery button").evaluate("e=>e===document.activeElement"),
        )
        check("no animation after failure", p.evaluate("!window.portfolioIntro"))
        p.close()
    p = visit("/ro/work/fkd", phone=True, missing="work-gallery.js")
    p.wait_for_selector("body > #reading h1")
    check(
        "localized project after a broken script",
        "FKD" in p.locator("body > #reading h1").inner_text()
        and p.locator("body > #reading .reading-cta").is_visible()
        and p.locator("body > #reading a[href='/ro/contact']").first.is_visible(),
    )
    p.close()
    check("no unexpected page errors " + str(errors), not errors)
    print(options.engine, len(checks), "intro checks passed", flush=True)
    if options.output:
        (options.output / "checks.json").write_text(json.dumps(checks, indent=2), "utf8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default=os.environ.get("REVIEW_ORIGIN", "http://127.0.0.1:8943"))
    parser.add_argument("--engine", choices=["chromium", "webkit"], default="chromium")
    parser.add_argument("--watchdog", action="store_true")
    parser.add_argument("--axe")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if args.output:
        args.output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = getattr(pw, args.engine).launch()
        try:
            run(browser, args)
        finally:
            browser.close()
