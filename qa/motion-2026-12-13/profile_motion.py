"""Measure scene state at animation frames. Use --video separately from timing runs."""

import argparse
import itertools
import json
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
PROFILES = {
    "desktop": ("chromium", 1440, 900, 1, False),
    "android": ("chromium", 412, 915, 2.625, True),
    "iphone": ("webkit", 390, 844, 3, True),
    "mini": ("webkit", 320, 568, 2, True),
    "landscape": ("webkit", 844, 390, 3, True),
    "retina": ("chromium", 1440, 900, 2, False),
    "tablet": ("webkit", 820, 1180, 2, True),
    "small": ("chromium", 360, 740, 3, True),
    "firefox": ("firefox", 1280, 800, 1, False),
    "safari": ("webkit", 1366, 768, 2, False),
}
READY = """s=>window.portfolioEntry?.mode===s && !portfolioEntry.pending
    && !portfolioRuntime.moving && !portfolioAbout.getState().transitioning"""


def stats(report):
    frames = report["frames"]
    first, last = frames[0][1], frames[-1][1]
    if abs(last - first) < 0.001:
        return {"settle": next((t for t, n, _ in report["events"] if n == "entrysettled"), None)}
    points = [(t, (scale - first) / (last - first)) for t, scale, *other in frames]

    def at(fraction):
        for (t1, k1), (t2, k2) in itertools.pairwise(points):
            if k1 < fraction <= k2:
                return round(t1 + (t2 - t1) * (fraction - k1) / (k2 - k1), 1)
        return 0

    intervals = [
        (t2 - t1, (k2 - k1) * 100)
        for (t1, k1), (t2, k2) in itertools.pairwise(points)
        if t1 <= at(0.9999) and t2 > 0
    ] or [(0, 0)]
    gaps = [dt for dt, step in intervals]
    return {
        "settle": next((t for t, n, _ in report["events"] if n == "entrysettled"), None),
        "start5": at(0.05),
        "middle80": round(at(0.9) - at(0.1), 1),
        "step": round(max(step for dt, step in intervals), 1),
        "maxFrame": round(max(gaps), 1),
        "medianFrame": round(median(gaps), 1),
        "gaps33": sum(dt > 33.45 for dt in gaps),
        "gaps50": sum(dt > 50.2 for dt in gaps),
        "backward": sum(step < -0.05 for dt, step in intervals),
    }


def open_browser(pw, engine):
    return getattr(pw, engine).launch(**({"channel": "chrome"} if engine == "chromium" else {}))


def examine(pw, name, args):
    engine, w, h, dpr, phone = PROFILES[name]
    browser = open_browser(pw, engine)
    folder = HERE / args.out
    folder.mkdir(exist_ok=True, parents=True)
    options = {
        "viewport": {"width": w, "height": h},
        "has_touch": phone,
        "is_mobile": phone,
        "device_scale_factor": dpr,
        "reduced_motion": "reduce" if args.reduce else "no-preference",
    }
    if engine == "firefox":
        options.pop("is_mobile")
    if args.video:
        options.update(record_video_dir=str(folder), record_video_size={"width": w, "height": h})
    context = browser.new_context(**options)
    page = context.new_page()
    page.set_default_timeout(16000)
    issues = []
    page.on("pageerror", lambda e: issues.append(str(e)))
    page.on("response", lambda r: issues.append([r.status, r.url]) if r.status >= 400 else None)
    if args.slow and engine == "chromium":
        dev = context.new_cdp_session(page)
        dev.send("Emulation.setCPUThrottlingRate", {"rate": args.slow})
    page.goto(args.url.rstrip("/") + "/?intro=off", wait_until="domcontentloaded")
    page.wait_for_function(READY, arg="home")
    page.wait_for_function("document.querySelectorAll('.desk-cutout[data-decoded]').length>=9")
    page.wait_for_timeout(620)
    page.evaluate((HERE / "sample.js").read_text("utf8"))
    series = []
    for i in range(args.count):
        for section, selector in [("about", "#about-control"), ("home", "#studio-back")]:
            page.evaluate("window.armed=true")
            item = page.locator(selector)
            if phone:
                item.tap()
            else:
                item.click()
            page.wait_for_function(READY, arg=section)
            page.wait_for_timeout(160)
            sample = page.evaluate("readFlight()")
            sample.update(iteration=i, scene=section)
            sample["stats"] = stats(sample)
            if i == 0:
                print(name, i, section, sample["stats"], flush=True)
            if section == "about" and not i:
                print(
                    "  ",
                    sample["events"],
                    sample["phone"],
                    sample["target"],
                    sample["active"],
                    flush=True,
                )
            series.append(sample)
            if args.shots and not i:
                page.screenshot(path=folder / f"{name}-{section}.png", scale="css")
                if section == "about" and phone:
                    page.locator("#studio-about").screenshot(path=folder / f"{name}-native.png")
            page.wait_for_timeout(330 if section == "home" else 130)
    report = {
        "name": name,
        "engine": engine,
        "version": browser.version,
        "issues": issues,
        "samples": series,
    }
    (folder / f"{name}.json").write_text(json.dumps(report, indent=2), encoding="utf8")
    context.close()
    if args.video:
        page.video.save_as(str(folder / (name + ".webm")))
        page.video.delete()
    browser.close()
    assert not issues, issues


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8943")
    parser.add_argument("--out", required=True)
    parser.add_argument("--count", default=3, type=int)
    parser.add_argument(
        "--devices", nargs="+", choices=PROFILES, default=["desktop", "android", "iphone"]
    )
    parser.add_argument("--slow", type=int)
    for flag in ["video", "shots", "reduce"]:
        parser.add_argument("--" + flag, action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        for name in args.devices:
            examine(pw, name, args)
