"""Verify keyboard, real pointer gestures and transitions on the published entry files."""

import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--url", default="http://127.0.0.1:8943/")
parser.add_argument("--out", type=Path, default=Path(__file__).parent / "gestures")
args = parser.parse_args()
args.out.mkdir(exist_ok=True, parents=True)
base = args.url.rstrip("/")
errors = []
checks = []


def check(title, condition):
    assert condition, title
    checks.append(title)


def page_for(browser, phone):
    page = browser.new_page(
        viewport={"width": 390, "height": 844} if phone else {"width": 1366, "height": 800},
        has_touch=phone,
        is_mobile=phone,
        device_scale_factor=2 if phone else 1,
    )
    page.route("**/_vercel/insights/script.js", lambda r: r.fulfill(body=""))
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.set_default_timeout(12000)
    return page


def settle(p, mode):
    p.wait_for_function(
        """mode=>window.portfolioEntry?.ready && portfolioEntry.mode===mode &&
      !portfolioEntry.pending && !portfolioRuntime.moving && !portfolioAbout.getState().transitioning""",
        arg=mode,
    )


def open_path(p, path, mode):
    p.goto(base + path, wait_until="commit")
    settle(p, mode)


def shoot(page, name):
    page.screenshot(path=args.out / (name + ".png"), scale="css")


def desktop(p):
    open_path(p, "/?intro=off", "home")
    p.wait_for_function("window.portfolioCharacter?.getState().active")
    x = p.evaluate("portfolioCharacter.getState().x")
    p.keyboard.down("ArrowRight")
    p.wait_for_timeout(350)
    p.keyboard.up("ArrowRight")
    check("walker moves", p.evaluate("portfolioCharacter.getState().x") > x)
    p.locator("#work-toggle").click()
    p.keyboard.press("Escape")
    settle(p, "home")
    check(
        "cancel while leaving",
        p.evaluate(
            "document.body.dataset.entry==='home'&&!document.querySelector('#studio-home').inert"
        ),
    )
    p.locator("#work-toggle").click()
    settle(p, "work")
    p.wait_for_function("!portfolioCharacter.getState().active")
    check("walker stops in Work", p.evaluate("!portfolioCharacter.getState().active"))
    card = p.locator("[data-case-link=btb]")
    box = card.bounding_box()
    x, y = box["x"] + box["width"] * 0.4, box["y"] + box["height"] * 0.45
    p.mouse.move(x, y)
    p.mouse.down()
    p.mouse.move(x + 92, y + 59, steps=9)
    p.mouse.up()
    settle(p, "work")
    check("drag on link pans without navigation", abs(p.evaluate("portfolioRuntime.camera.x")) > 50)
    p.locator(".work-reset").click()
    settle(p, "work")
    check(
        "centered by reset",
        p.evaluate("portfolioRuntime.camera.x===0&&portfolioRuntime.camera.zoom===1"),
    )
    card.focus()
    p.keyboard.press("=")
    settle(p, "work")
    check("keyboard zoom", p.evaluate("portfolioRuntime.camera.zoom>1"))
    p.keyboard.press("0")
    p.keyboard.press("Enter")
    settle(p, "detail")
    check("enter opens focused project", p.evaluate("portfolioRuntime.focusedKey==='btb'"))
    p.keyboard.press("Escape")
    settle(p, "work")
    check("back to focused link", card.evaluate("e=>document.activeElement===e"))
    for i in range(2):
        p.go_forward()
        p.go_back()
        settle(p, "work")
        check(
            "Back before animation completes " + str(i),
            p.evaluate("!portfolioRuntime.focusedKey&&!portfolioEntry.pending"),
        )
    p.keyboard.press("Home")
    settle(p, "home")
    check("home returns without replay", not p.locator("#studio-loader").count())
    p.locator("#about-control").click()
    p.locator("#nav-contact").click()
    p.wait_for_function("portfolioAbout.getState().view==='contact'")
    settle(p, "about")
    check("queued phone navigation", p.url.endswith("view=contact"))
    p.keyboard.press("Escape")
    p.wait_for_function("portfolioAbout.getState().view==='profile'")
    p.keyboard.press("Home")
    settle(p, "home")
    print("desktop interactions", len(checks), "OK", flush=True)


def touch(p):
    open_path(p, "/?view=work", "work")
    cdp = p.context.new_cdp_session(p)

    def gesture(kind, *points):
        contacts = [
            {"x": x, "y": y, "id": i, "radiusX": 4, "radiusY": 4, "force": 1}
            for i, (x, y) in enumerate(points)
        ]
        cdp.send("Input.dispatchTouchEvent", {"type": "touch" + kind, "touchPoints": contacts})

    gesture("Start", (125, 342), (255, 342))
    for k in range(1, 9):
        gesture("Move", (125 - 8 * k, 342), (255 + 8 * k, 342))
    gesture("End")
    settle(p, "work")
    check("two-finger zoom", p.evaluate("portfolioRuntime.camera.zoom>1.45"))
    p.locator(".work-reset").tap()
    settle(p, "work")
    check("reset after pinch", p.evaluate("portfolioRuntime.camera.zoom===1"))
    p.locator("[data-case-link=fkd]").tap()
    settle(p, "detail")
    p.wait_for_selector(".case-slide:first-child .case-media[data-loaded]")
    box = p.locator(".case-track").bounding_box()
    y = round(box["y"] + box["height"] * 0.43)
    gesture("Start", (310, y))
    # Dispatch a deliberate swipe and release after a brief hold. On slow test
    # runners, a zero-duration flick can still be in the browser's input queue.
    for x in range(290, 35, -20):
        gesture("Move", (x, y))
        p.wait_for_timeout(16)
    p.wait_for_timeout(80)
    gesture("End")
    p.wait_for_function("portfolioRuntime.materialIndex===1")
    check("swipe one material", not p.locator("dialog[open]").count())
    p.set_viewport_size({"width": 844, "height": 390})
    p.wait_for_timeout(400)
    check("rotation preserves material", p.evaluate("portfolioRuntime.materialIndex===1"))
    shoot(p, "landscape-detail")
    p.locator("#studio-back").tap()
    settle(p, "work")
    check("landscape return", p.locator(".work-print").count() == 6)
    print("touch interactions", len(checks), "OK", flush=True)


def layouts(p):
    for w, h in [
        (320, 568),
        (375, 667),
        (568, 320),
        (667, 375),
        (844, 390),
        (768, 1024),
        (1024, 640),
        (1920, 1080),
    ]:
        p.set_viewport_size({"width": w, "height": h})
        open_path(p, "/?intro=off", "home")
        p.wait_for_function("document.querySelector('#studio-home').dataset.paperReveal==='done'")
        p.wait_for_function("document.querySelectorAll('.desk-cutout[data-decoded]').length===9")
        shoot(p, f"home-{w}")
        for sel in [
            "#work-toggle",
            ".phone-trigger",
            "#enter-work",
            ".desk-notebook",
            "#nav-contact",
            "#language-toggle",
        ]:
            check(
                f"hit {w} {sel}",
                p.locator(sel).evaluate("""e=>{
              const r=e.getBoundingClientRect();
              return e.contains(document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5))
            }"""),
            )
        p.locator("#work-toggle").click()
        settle(p, "work")
        p.wait_for_function(
            "Array.from(document.querySelectorAll('.work-print img')).every(i=>i.naturalWidth)"
        )
        shoot(p, f"work-{w}")
        check(
            "hit all cards " + str(w),
            p.locator(".work-print").evaluate_all("""cards=>cards.length===6&&cards.every(e=>{
          const r=e.getBoundingClientRect();
          return e.contains(document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5))
        })"""),
        )
        p.locator("[data-case-link=andra]").click()
        settle(p, "detail")
        p.wait_for_selector(".case-media[data-loaded]")
        shoot(p, f"detail-{w}")
        check(
            "media visible " + str(w),
            p.locator(".case-media").first.evaluate("""e=>{
           const r=e.getBoundingClientRect();return r.width>60&&r.height>45&&r.top>0&&r.bottom<=innerHeight
        }"""),
        )
        print("layout", w, h, "OK", flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    try:
        for index, fn in enumerate([desktop, touch, layouts]):
            page = page_for(browser, index > 0)
            try:
                fn(page)
            except Exception:
                shoot(page, "error-" + fn.__name__)
                print(page.url, checks[-3:], errors, flush=True)
                raise
            finally:
                page.close()
        check("no browser errors " + str(errors), not errors)
        print(len(checks), "interaction and layout checks passed", flush=True)
    finally:
        browser.close()
