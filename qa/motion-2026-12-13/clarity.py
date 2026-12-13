"""Compare rendered text after motion against a fresh direct visit at the same DPR."""

import argparse
import io
import json

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright
from profile_motion import HERE, PROFILES, READY, open_browser

SELECTORS = {
    "name": ".about-profile-heading h1",
    "bio": ".about-profile-bio",
    "location": ".about-profile-place",
    "heading": ".about-photos-heading",
    "photos": ".about-photo-grid",
}
RECTS = """selectors=>Object.fromEntries(Object.entries(selectors).map(([key,sel])=>{
 const r=document.querySelector(sel).getBoundingClientRect();
 return [key,[r.left,r.top,r.right,r.bottom].map(t=>Math.round(t*devicePixelRatio))];
}))"""
LOADED = """() => {
  const panel=document.querySelector('#studio-about');
  return panel?.dataset.visible==='true' && !panel.getAnimations().length
    && [...panel.querySelectorAll('.about-profile-page img')].every(i=>i.complete&&i.naturalWidth)
    && document.fonts.status==='loaded';
}"""


def photograph(page, folder, tag):
    page.wait_for_function(READY, arg="about")
    page.wait_for_function(LOADED)
    page.wait_for_timeout(320)
    regions = page.evaluate(RECTS, SELECTORS)
    screen = page.screenshot(scale="device", path=folder / f"{tag}.png")
    image = Image.open(io.BytesIO(screen)).convert("RGB")
    return {name: image.crop(box) for name, box in regions.items()}


def run(pw, options, device):
    engine, w, h, dpr, touch = PROFILES[device]
    browser = open_browser(pw, engine)
    folder = HERE / options.out / device
    folder.mkdir(exist_ok=True, parents=True)
    results = {}
    errors = []
    for mode in ("direct", "motion", "after-return", "after-rotation"):
        page = browser.new_page(
            viewport={"width": w, "height": h},
            device_scale_factor=dpr,
            is_mobile=touch,
            has_touch=touch,
        )
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "response",
            lambda r: errors.append(str(r.status) + " " + r.url) if r.status >= 400 else None,
        )

        def click(selector, page=page):
            button = page.locator(selector)
            button.tap() if touch else button.click()

        if mode == "direct":
            page.goto(options.url + "/about", wait_until="domcontentloaded")
        else:
            page.goto(options.url + "/?intro=off", wait_until="domcontentloaded")
            page.wait_for_function(READY, arg="home")
            page.wait_for_function(
                "document.querySelector('#studio-home').dataset.paperReveal==='done'"
            )
            click("#about-control")
            page.wait_for_function(READY, arg="about")
            if mode == "after-return":
                click(".about-nav-contact")
                page.wait_for_function(
                    "portfolioAbout.getState().view==='contact'&&!portfolioAbout.getState().transitioning"
                )
                click(".about-contact-back")
                page.wait_for_function(
                    "portfolioAbout.getState().view==='profile'&&!portfolioAbout.getState().transitioning"
                )
            if mode == "after-rotation":
                page.set_viewport_size({"width": h, "height": w})
                page.wait_for_timeout(370)
                page.set_viewport_size({"width": w, "height": h})
                page.wait_for_timeout(370)
        current = photograph(page, folder, mode)
        page.close()
        if mode == "direct":
            ref = current
            continue
        results[mode] = {}
        for name, bitmap in current.items():
            previous = ref[name]
            assert bitmap.size == previous.size, (device, mode, name, previous.size, bitmap.size)
            diff = ImageChops.difference(bitmap, previous)
            extremes = [x[1] for x in diff.getextrema()]
            mask = diff.convert("L").histogram()
            results[mode][name] = {
                "size": bitmap.size,
                "max": max(extremes),
                "changed_luma": sum(mask[1:]),
                "luma_over_10": sum(mask[11:]),
            }
        print(device, mode, {key: rec["max"] for key, rec in results[mode].items()}, flush=True)
    (folder / "summary.json").write_text(json.dumps(results, indent=2), encoding="utf8")
    browser.close()
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8946")
    parser.add_argument("--out", default="clarity")
    parser.add_argument(
        "--devices",
        nargs="+",
        choices=PROFILES,
        default=["iphone", "landscape", "android", "desktop"],
    )
    args = parser.parse_args()
    args.url = args.url.rstrip("/")
    with sync_playwright() as pw:
        for device in args.devices:
            run(pw, args, device)
