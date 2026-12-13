"""Regression tests for the paper phone, including interrupted and reduced motion."""

import argparse
import json

from playwright.sync_api import sync_playwright
from profile_motion import HERE, PROFILES, READY, open_browser

SIZES = [
    (320, 568),
    (375, 667),
    (390, 844),
    (393, 852),
    (430, 932),
    (600, 880),
    (601, 880),
    (650, 900),
    (680, 940),
    (681, 940),
    (820, 1180),
    (901, 1050),
    (1071, 896),
    (1440, 900),
    (520, 320),
    (568, 320),
    (667, 375),
    (700, 400),
    (701, 375),
    (844, 390),
    (932, 430),
]
GEOMETRY = """() => {
  const q = s=>document.querySelector(s), box = e=>e.getBoundingClientRect();
  const phone=q('.desk-phone'), pane=q('#studio-about'), profile=q('.about-phone-profile');
  const r=box(phone), s=box(pane), bio=q('.about-profile-bio');
  const pills=[...document.querySelectorAll('.studio-nav .nav-pill')].filter(e=>!e.hidden);
  const hits=[...pills,q('#open-text'),q('#language-toggle'),q('#home-control')];
  let unreadable=hits.filter(e=>{
    const b=box(e);
    return !e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  }).map(e=>e.id);
  const row=pills.map(e=>Math.round(box(e).top));
  const controls=[...document.querySelectorAll('.about-phone-nav button,.about-profile-back')];
  const touch=controls.map(e=>[box(e).width,box(e).height]);
  const all=hits.map(box);
  const collision=all.some((a,i)=>all.slice(i+1).some(b=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
    Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1));
  const m=new DOMMatrix(getComputedStyle(phone).transform);
  const scale=Math.hypot(m.a,m.b);
  return {w:innerWidth,h:innerHeight,row,unreadable,collision,current:q('.studio-nav [aria-current=page]')?.id,
   safe:r.left>12 && r.right<innerWidth-12 && r.top+1>=portfolioSafeArea.top && r.bottom<=portfolioSafeArea.bottom+1,
   unit:Math.abs(scale-1)<0.001 && Math.abs(s.width-pane.offsetWidth)<1 && Math.abs(s.height-pane.offsetHeight)<1,
   fit:profile.scrollWidth-profile.clientWidth, readable:parseFloat(getComputedStyle(bio).fontSize),
   touchMin:Math.round(Math.min(...touch.flat())), paper:[r.x,r.y,r.width,r.height],glass:[s.x,s.y,s.width,s.height],
   src:phone.querySelector('img').currentSrc.split('/').pop(),
   width:document.documentElement.scrollWidth, dpr:devicePixelRatio, lang:document.documentElement.lang};
}"""


def run(pw, name, args):
    engine, w, h, dpr, phone = PROFILES[name]
    out = HERE / args.out
    out.mkdir(exist_ok=True, parents=True)
    tag = name + ("-sizes" if args.sizes else "-actions")
    b = open_browser(pw, engine)
    opts = {
        "viewport": {"width": w, "height": h},
        "is_mobile": phone,
        "has_touch": phone,
        "device_scale_factor": dpr,
        "reduced_motion": "reduce" if args.sizes else "no-preference",
    }
    if engine == "firefox":
        opts.pop("is_mobile")
    p = b.new_page(**opts)
    issues, checks, records, previews = [], [], [], []
    p.on(
        "request",
        lambda r: (
            previews.append(r.url.split("/")[-1])
            if "/assets/previews/photo-" in r.url or "/assets/about/instagram/" in r.url
            else None
        ),
    )
    p.set_default_timeout(12000)
    p.on("pageerror", lambda e: issues.append(str(e)))
    p.on("response", lambda r: issues.append(f"{r.status} {r.url}") if r.status >= 400 else None)
    base = args.url.rstrip("/")

    def check(title, cond, detail=None):
        if not cond:
            issues.append([title, detail])
            print("FAIL", title, detail, flush=True)
        else:
            checks.append(title)

    def settle(section):
        p.wait_for_function(READY, arg=section)

    def click(selector):
        item = p.locator(selector).first
        item.tap() if phone else item.click()

    def load(path="/?intro=off", scene="home"):
        p.goto(base + path, wait_until="domcontentloaded")
        settle(scene)
        p.evaluate("document.fonts.ready")

    def snap(key):
        p.wait_for_timeout(330)
        p.screenshot(path=out / f"{name}-{key}.png", scale="css")

    def ready():
        p.wait_for_function(
            """[...document.querySelectorAll('.about-photo-grid img,.about-profile-heading img,.desk-phone .desk-cutout>img')].every(i=>i.complete&&i.naturalWidth)"""
        )
        p.wait_for_function("document.querySelector('#studio-about').getAnimations().length===0")

    def geometry():
        data = p.evaluate(GEOMETRY)
        records.append(data)
        key = f"{data['lang']} {data['w']}×{data['h']}"
        check(
            key + " five actions on one line",
            len(data["row"]) == 5 and len(set(data["row"])) == 1,
            data["row"],
        )
        check(
            key + " navigation clear",
            not data["unreadable"] and not data["collision"],
            data["unreadable"],
        )
        check(key + " actual-size screen", data["unit"], data["glass"])
        check(key + " device inside safe area", data["safe"], data["paper"])
        check(key + " horizontal fit", data["fit"] <= 1 and data["width"] == data["w"], data)
        check(key + " size of controls", data["touchMin"] >= 44, data["touchMin"])
        check(
            key + " legible profile",
            data["readable"] >= (12.9 if data["h"] <= 520 else 13.99),
            data["readable"],
        )
        check(key + " active about", data["current"] == "about-control")

    try:
        if args.sizes:
            for lang in ["en", "ro", "ru"]:
                load(("" if lang == "en" else "/" + lang) + "/about", "about")
                ready()
                for wi, hi in SIZES:
                    p.set_viewport_size({"width": wi, "height": hi})
                    p.evaluate(
                        "()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))"
                    )
                    geometry()
                    if lang == "ru" and wi in [320, 601, 844]:
                        snap(f"ru-{wi}")
                print(name, lang, len(checks), "geometry checks", flush=True)
        else:
            load()
            p.wait_for_function(
                "document.getElementById('studio-home').dataset.paperReveal==='done'"
            )

            def position():
                return p.evaluate(
                    """() => {let r=document.querySelector('.desk-phone').getBoundingClientRect();return [r.x,r.y,r.width,r.height]}"""
                )

            def same(first, second):
                return max(abs(a - bb) for a, bb in zip(first, second)) < 1.1

            def snapshots():
                return list(previews)

            check("no photo requests at home", not snapshots())
            click("#nav-contact")
            settle("about")
            check("contact skips photos", not snapshots())
            check("contact label", p.url.endswith("/contact"))
            click("#studio-back")
            settle("home")
            for selector in ["#about-control", "#nav-contact", ".phone-trigger"]:
                p.evaluate(
                    """s=>{document.querySelector(s).click();setTimeout(()=>portfolioEntry.back(),85)}""",
                    selector,
                )
                p.wait_for_timeout(820)
                settle("home")
                check(
                    selector + " immediate back",
                    p.evaluate("""!portfolioAbout.getState().visible&&
                    portfolioComposition.getState().phase==='home'&&!document.querySelector('.desk-phone[data-native-size]')"""),
                )
            p.evaluate(
                """()=>{document.querySelector('#about-control').click(); setTimeout(()=>document.querySelector('#nav-contact').click(),60)}"""
            )
            p.wait_for_function(
                "location.pathname==='/contact' && portfolioAbout.getState().view==='contact'"
            )
            settle("about")
            check("quick About then Contact", p.url.endswith("/contact"))
            click("#home-control")
            settle("home")
            for index in range(3):
                if index:
                    p.locator("#enter-work").focus()
                    p.keyboard.press("PageDown")
                    p.wait_for_function("!portfolioComposition.getState().active")
                start = position()
                check(
                    "arrangement " + str(index),
                    p.evaluate("Math.round(portfolioComposition.getState().progress)%3") == index,
                )
                click(".phone-trigger" if index == 1 else "#about-control")
                settle("about")
                ready()
                geometry()
                origin = position()
                if not index:
                    snap("about")
                    files = snapshots()
                    check(
                        "one avatar and six previews",
                        len(files) == 7 and len(set(files)) == 7,
                        files,
                    )
                    check(
                        "no full photos before opening",
                        not any(i.startswith("photo-") and i.endswith(".jpg") for i in files),
                        files,
                    )
                    tiles = p.locator(".about-photo-grid img").evaluate_all("""images=>images.map(i=>[i.currentSrc.split('/').pop(),
                        Math.round(i.getBoundingClientRect().width*devicePixelRatio)])""")
                    check(
                        "tile sources fit display pixels",
                        all((352 if "-352." in src else 256) + 1 >= width for src, width in tiles),
                        tiles,
                    )
                    check(
                        "1x and 2x use compact images",
                        dpr > 2 or not any("-352." in src for src, _ in tiles),
                        tiles,
                    )
                    if phone:
                        p.locator("#studio-about").screenshot(path=out / f"{name}-detail-3x.png")
                        check(
                            "direct touch does not force the arrow focus ring",
                            p.evaluate(
                                "!document.querySelector('.about-profile-back').matches(':focus-visible')"
                            ),
                        )
                    check("no burst above phone", not p.locator(".studio-click-burst").count())
                    check(
                        "compositor has released phone",
                        p.evaluate(
                            "document.querySelector('.desk-phone').getAnimations().length===0"
                        ),
                    )
                click("#nav-contact")
                settle("about")
                check("stationary contact " + str(index), same(origin, position()))
                if not index:
                    snap("contact")
                click(".about-contact-back")
                settle("about")
                check(
                    "profile returns " + str(index),
                    same(origin, position()) and p.url.endswith("/about"),
                )
                if index == 0:
                    p.locator(".about-phone-profile").evaluate("e=>e.scrollTop=e.scrollHeight")
                    pos = p.locator(".about-phone-profile").evaluate("e=>e.scrollTop")
                    click('button[data-photo="5"]')
                    settle("about")
                    p.wait_for_function(
                        "document.querySelector('.about-photo-figure img').naturalWidth>0"
                    )
                    check("photo end reached", p.locator(".about-photo-next").is_disabled())
                    click(".about-photo-previous")
                    settle("about")
                    check("photo step", p.evaluate("portfolioAbout.getState().photo===4"))
                    click(".about-photo-back")
                    settle("about")
                    check(
                        "restored scroll",
                        abs(pos - p.locator(".about-phone-profile").evaluate("e=>e.scrollTop")) < 2,
                    )
                click("#about-control")
                settle("home")
                check(
                    "back to same position " + str(index),
                    same(start, position()),
                    [start, position()],
                )
            p.evaluate("document.getElementById('about-control').click()")
            p.wait_for_timeout(80)
            p.set_viewport_size({"width": h, "height": w})
            settle("about")
            ready()
            p.wait_for_timeout(270)
            geometry()
            snap("rotated")
            p.evaluate("document.getElementById('home-control').click()")
            p.wait_for_timeout(72)
            p.set_viewport_size({"width": w, "height": h})
            settle("home")
            p.wait_for_timeout(300)
            check(
                "rotation on exit releases the phone",
                p.evaluate("""!document.querySelector('.desk-phone[data-native-size]') &&
                portfolioComposition.getState().phase==='home'"""),
            )
            click("#about-control")
            settle("about")
            p.go_back()
            settle("home")
            p.go_forward()
            settle("about")
            check("back and forward", p.evaluate("portfolioAbout.getState().visible"))
            p.set_viewport_size({"width": w, "height": h})
            p.wait_for_timeout(260)
            click("#home-control")
            settle("home")
            p.evaluate("document.getElementById('about-control').click()")
            p.wait_for_timeout(78)
            p.emulate_media(reduced_motion="reduce")
            settle("about")
            check(
                "reduce during flight",
                p.evaluate("""portfolioComposition.getState().phase==='phone' &&
                document.querySelector('.desk-phone').getAnimations({subtree:true}).length===0"""),
            )
            click("#studio-back")
            settle("home")
            p.emulate_media(reduced_motion="no-preference")
            p.evaluate("document.querySelector('.desk-phone').animate=undefined")
            click("#about-control")
            settle("about")
            ready()
            geometry()
            click("#studio-back")
            settle("home")
            check(
                "fallback without native phone animation",
                p.evaluate("portfolioComposition.getState().enabled"),
            )
            p.evaluate("delete document.querySelector('.desk-phone').animate")
            p.locator("#about-control").focus()
            p.keyboard.press("Enter")
            settle("about")
            check(
                "keyboard focus on inner back",
                p.evaluate("document.activeElement.matches('.about-profile-back:focus-visible')"),
            )
            p.keyboard.press("Escape")
            settle("home")
            check(
                "keyboard focus restored", p.evaluate("document.activeElement.id==='about-control'")
            )
            print(name, len(checks), "checks", len(issues), "issues", flush=True)
    except Exception as e:
        issues.append(str(e))
        print(tag, p.url, checks[-3:], flush=True)
        p.screenshot(path=out / f"{tag}-failure.png", scale="css", timeout=8000)
        raise
    finally:
        data = {
            "browser": b.version,
            "checks": checks,
            "issues": issues,
            "records": records,
            "previews": previews,
        }
        (out / (tag + ".json")).write_text(
            json.dumps(data, indent=2, ensure_ascii=False), encoding="utf8"
        )
        b.close()
    return len(issues)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8943/")
    parser.add_argument("--out", default="phone")
    parser.add_argument(
        "--devices", nargs="+", choices=PROFILES, default=["desktop", "iphone", "android"]
    )
    parser.add_argument("--sizes", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        failures = sum(run(pw, n, args) for n in args.devices)
        raise SystemExit(int(bool(failures)))
