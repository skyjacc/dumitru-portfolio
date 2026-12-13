"""Exercise the desk illustrations, in-phone gestures, focus and interrupted navigation."""

import argparse
import json

from playwright.sync_api import Error as BrowserError
from playwright.sync_api import sync_playwright
from profile_motion import HERE, PROFILES, READY, open_browser


def exercise(pw, name, args):
    engine, width, height, dpr, mobile = PROFILES[name]
    b = open_browser(pw, engine)
    p = b.new_page(
        viewport={"width": width, "height": height},
        has_touch=mobile,
        is_mobile=mobile,
        device_scale_factor=dpr,
    )
    out = HERE / args.out
    out.mkdir(exist_ok=True, parents=True)
    p.set_default_timeout(10000)
    issues, checks, traces = [], [], []
    p.on("pageerror", lambda e: issues.append(str(e)))
    p.on("response", lambda r: issues.append([r.status, r.url]) if r.status >= 400 else None)
    # Both outcomes are simulated in an isolated page. Leave the system clipboard untouched.
    p.add_init_script("""Object.defineProperty(navigator,'clipboard',{value:{
        async writeText(text) {
            if (window.denyCopy) throw new DOMException('Denied','NotAllowedError');
            window.testCopy=text;
        }
    }});""")

    def check(title, result, detail=None):
        if result:
            checks.append(title)
        else:
            issues.append([title, detail])
            print(name, "FAIL", title, str(detail)[:220], flush=True)

    def settle(section="about"):
        p.wait_for_function(READY, arg=section)

    def check_phone(label, expected):
        state = p.evaluate("""()=>[
            location.pathname.replace(/^\\/(en|ro|ru)\\//,'/'),
            portfolioAbout.getState().view,
            document.body.dataset.phoneView,
            document.querySelector('#studio-about').dataset.view,
            [...document.querySelectorAll('.studio-nav [aria-current=page]')].map(e=>e.id),
            document.querySelector('.about-phone-nav [aria-current=page]')?.dataset.phoneNav
        ]""")
        contact = expected == "contact"
        check(
            label,
            state
            == [
                "/contact" if contact else "/about",
                expected,
                expected,
                expected,
                ["nav-contact" if contact else "about-control"],
                expected,
            ],
            state,
        )

    def activate(selector):
        item = p.locator(selector).first
        if mobile:
            item.tap()
        else:
            item.click()

    def nav():
        return p.evaluate("window.portfolioNav.getState()")

    def quiet():
        state = nav()
        return not any(
            state[k]
            for k in [
                "hammerActive",
                "eyeAnimating",
                "processAnimating",
                "heartAnimating",
                "backAnimating",
            ]
        )

    def swipe(left=True):
        el = p.locator(".about-photo-figure img")
        rect = el.bounding_box()
        y = int(rect["y"] + rect["height"] / 2)
        x = int(rect["x"] + rect["width"] / 2)
        a, b = (x + 50, x - 50) if left else (x - 50, x + 50)
        if mobile and engine == "chromium":
            for n in range(7):
                points = [{"x": round(a + (b - a) * n / 6), "y": y}]
                cdp.send(
                    "Input.dispatchTouchEvent",
                    {"type": "touchStart" if not n else "touchMove", "touchPoints": points},
                )
            cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        else:
            p.mouse.move(a, y)
            p.mouse.down()
            p.mouse.move(b, y, steps=6)
            p.mouse.up()

    def photo(index):
        p.wait_for_function(
            """n=>{const img=document.querySelector('.about-photo-figure img');
            return img.complete && img.naturalWidth && img.currentSrc.endsWith('/photo-'+n+'.jpg')}""",
            arg=index,
        )
        state = p.evaluate("""()=>[portfolioAbout.getState().photo+1,
            document.querySelector('.about-photo-count').textContent.trim(),
            document.querySelector('.about-photo-figure img').alt,
            document.querySelector('.about-photo-previous').disabled,
            document.querySelector('.about-photo-next').disabled]""")
        check(
            "photo " + str(index),
            state[:2] == [index, f"{index} / 6"]
            and state[2]
            and state[3:] == [index == 1, index == 6],
            state,
        )

    try:
        if mobile and engine == "chromium":
            cdp = p.context.new_cdp_session(p)
        p.goto(args.url.rstrip("/") + "/?intro=off", wait_until="domcontentloaded")
        settle("home")
        p.wait_for_function("document.getElementById('studio-home').dataset.paperReveal==='done'")
        p.wait_for_function("window.portfolioNav?.getState().mounted")
        if not mobile and p.evaluate("matchMedia('(hover:hover) and (pointer:fine)').matches"):
            p.mouse.move(110, 620)
            p.wait_for_function(
                "!portfolioNav.getState().eyeAnimating && portfolioNav.getState().eyeOffset[0][0]<-1"
            )
            state = nav()
            eye = state["eyeOffset"]
            check(
                "pupils follow together without exceeding the mask",
                eye[0] == eye[1] and (eye[0][0] / 20) ** 2 + (eye[0][1] / 34) ** 2 <= 1.001,
                eye,
            )
            p.evaluate("window.dispatchEvent(new Event('blur'))")
            p.wait_for_function("!portfolioNav.getState().eyeAnimating")
            check("pupils reset on blur", nav()["eyeOffset"] == [[0, 0], [0, 0]])
            p.locator("#work-toggle").hover()
            p.wait_for_function("portfolioNav.getState().strikes>=2")
            check(
                "hammer hits the Work label",
                nav()["hammerActive"] and p.locator(".studio-work-letter").count() >= 4,
            )
            p.mouse.move(380, 550)
            p.wait_for_function("!document.querySelector('.studio-work-letter')")
            check(
                "Work label restored",
                not nav()["hammerActive"]
                and p.locator("#work-toggle").inner_text().strip() == "Work",
            )
            p.locator("#work-toggle").hover()
            p.wait_for_timeout(85)
            p.mouse.move(380, 550)
            p.locator("#work-toggle").hover()
            p.wait_for_timeout(80)
            p.mouse.move(290, 350)
            p.wait_for_function("!document.querySelector('.studio-work-letter')")
            check("leave and enter while the label resets", not nav()["hammerActive"])
            p.locator("#process-control").hover()
            p.wait_for_function("portfolioNav.getState().processAnimating")
            p.mouse.move(480, 380)
            p.wait_for_function("!portfolioNav.getState().processAnimating")
            check(
                "star finishes two turns",
                abs(nav()["processAngle"] - 870) < 0.01,
                nav()["processAngle"],
            )
            p.locator("#nav-contact").hover()
            p.wait_for_function("portfolioNav.getState().heartAmplitude>.7")
            p.wait_for_function(
                "parseFloat(document.querySelector('.studio-heart').style.transform.slice(6))>1.05"
            )
            check("double beat on hover", nav()["heartAnimating"])
            p.mouse.move(450, 610)
            p.wait_for_function("!portfolioNav.getState().heartAnimating")
            check("heart settles after leave", nav()["heartAmplitude"] == 0)
            p.evaluate("""()=>['work-toggle','nav-contact','process-control'].forEach(id=>
                document.getElementById(id).dispatchEvent(new PointerEvent('pointerenter',{pointerType:'touch'})))""")
            p.wait_for_timeout(380)
            check("hybrid input ignores touch hover", quiet(), nav())
            p.mouse.click(15, 480)
            p.wait_for_function("document.querySelector('.studio-click-burst')")
            p.wait_for_function("!document.querySelector('.studio-click-burst')")
            check("desk feedback released", not p.locator(".studio-click-burst").count())
        else:
            check("no hover at rest", quiet(), nav())
        activate("#about-control")
        settle()
        if not mobile and p.evaluate("matchMedia('(hover:hover) and (pointer:fine)').matches"):
            p.locator("#studio-back").hover()
            p.wait_for_function("portfolioNav.getState().backProgress===1")
            check("back arrow reaches full length", not nav()["backAnimating"])
            p.mouse.move(100, 300)
            p.wait_for_function("portfolioNav.getState().backProgress===0")
            check("back arrow returns to rest", not nav()["backAnimating"])
        activate(".about-nav-grid")
        p.wait_for_timeout(550)
        check(
            "grid shortcut stays inside screen",
            p.evaluate("""()=>{
            const img=document.querySelector('.about-photo-grid img').getBoundingClientRect();
            const r=document.querySelector('.about-phone-profile').getBoundingClientRect();
            return img.top>=r.top-1 && img.bottom<=r.bottom+1 && window.scrollY===0}"""),
        )
        activate('[data-photo="0"]')
        photo(1)
        swipe()
        photo(2)
        swipe(False)
        photo(1)
        swipe(False)
        photo(1)
        p.keyboard.press("ArrowRight")
        photo(2)
        for i in range(3, 7):
            activate(".about-photo-next")
            photo(i)
        swipe()
        photo(6)
        p.keyboard.press("Escape")
        settle()
        check(
            "Escape closes just the photo", p.evaluate("portfolioAbout.getState().view==='profile'")
        )
        activate(".about-nav-profile")
        p.wait_for_function("document.querySelector('.about-phone-profile').scrollTop<1")
        check("profile shortcut scrolls back to the top", True)
        check_phone("profile after photo", "profile")
        activate(".about-nav-contact")
        settle()
        check_phone("inner contact updates header", "contact")
        activate(".about-contact-back")
        settle()
        check_phone("inner back updates header", "profile")
        p.evaluate("""()=>{document.querySelector('.about-nav-contact').click();
            setTimeout(()=>document.querySelector('.about-nav-profile').click(),60);
            setTimeout(()=>document.querySelector('.about-nav-contact').click(),118)}""")
        p.wait_for_timeout(700)
        settle()
        check_phone("header after rapid inner switches", "contact")
        panels = p.evaluate("""()=>[location.pathname,portfolioAbout.getState().view,
             document.querySelectorAll('.about-phone-pages > :not([hidden]):not([inert])').length,
             document.querySelector('.about-phone-nav [aria-current=page]').dataset.phoneNav,
             document.querySelector('#studio-about').getAnimations({subtree:true}).length]""")
        check(
            "rapid inner switches settle on the last tab",
            panels == ["/contact", "contact", 1, "contact", 0],
            panels,
        )
        address = p.locator(".about-contact-email").get_attribute("href")
        check(
            "email and Instagram are valid destinations",
            address.startswith("mailto:")
            and "@" in address
            and p.locator(".about-contact-instagram").get_attribute("href")
            == p.locator(".about-instagram").get_attribute("href"),
        )
        activate(".about-copy-email")
        p.wait_for_function(
            'window.testCopy && document.querySelector(".about-copy-status").textContent'
        )
        check(
            "copy action received the email without changing the OS clipboard",
            p.evaluate("window.testCopy") == address[7:],
        )
        p.evaluate("window.denyCopy=true")
        activate(".about-copy-email")
        p.wait_for_selector(".about-email-fallback input:visible")
        check(
            "manual selection when clipboard denied",
            p.evaluate("""()=>{
            const input=document.querySelector('.about-email-fallback input');
            return input.selectionStart===0 && input.selectionEnd===input.value.length}"""),
        )
        activate(".about-contact-back")
        settle()
        check_phone("header after manual copy fallback", "profile")
        for lang in ["ro", "ru", "en"]:
            activate("#language-toggle")
            activate('[data-locale="' + lang + '"]')
            p.wait_for_function("lang=>portfolioAbout.getState().locale===lang", arg=lang)
            langstate = p.evaluate("""()=>[document.documentElement.lang,document.querySelector('#studio-about').lang,
                document.querySelector('#about-control').getAttribute('aria-current'),document.title,location.pathname]""")
            check(
                "profile language " + lang,
                langstate[:3] == [lang, lang, "page"]
                and langstate[4] == ("" if lang == "en" else "/" + lang) + "/about",
                langstate,
            )
            traces.append(langstate)
        check("distinct localized document titles", len({a[3] for a in traces}) == 3, traces)
        activate("#open-text")
        p.wait_for_selector("#text-view[open]")
        p.keyboard.press("Escape")
        p.wait_for_function("!document.querySelector('#text-view').open")
        check(
            "text dialog returns to opener without closing About",
            p.evaluate("portfolioEntry.mode==='about' && document.activeElement.id==='open-text'"),
        )
        p.go_back()
        settle()
        check(
            "browser Back can still return to Contact",
            p.url.endswith("/contact") and p.evaluate("portfolioAbout.getState().view==='contact'"),
            p.url,
        )
        check_phone("header on browser back", "contact")
        p.go_forward()
        settle()
        check_phone("header on browser forward", "profile")
        check("browser Forward returns to the profile", p.url.endswith("/about"))
        activate("#studio-back")
        settle("home")
        check(
            "global Back skips the prior phone panel",
            not p.evaluate("portfolioAbout.getState().visible"),
        )
        activate("#about-control")
        settle()
        reversal = p.evaluate("""()=>new Promise(resolve=>{
            document.querySelector('#nav-contact').click();
            const r=()=>document.querySelector('.about-phone-contact').getBoundingClientRect().x;
            setTimeout(()=>{
                const start=r();
                document.querySelector('.about-nav-profile').click();
                resolve([start,r()]);
            },68);
        })""")
        settle()
        p.wait_for_function(READY, arg="about")
        check_phone("header after reversal", "profile")
        check("reverse without a jump", abs(reversal[0] - reversal[1]) < 2, reversal)
        check(
            "reversed header intent updates URL and current tab",
            p.url.endswith("/about") and p.evaluate("portfolioAbout.getState().view==='profile'"),
            p.url,
        )
        activate("#studio-back")
        settle("home")
        p.emulate_media(reduced_motion="reduce")
        p.locator("#work-toggle").hover()
        p.wait_for_timeout(450)
        check(
            "motion preference resets header",
            quiet() and not p.locator(".studio-work-letter").count(),
            nav(),
        )
        activate("#nav-contact")
        settle()
        check(
            "reduced mode has no movement on the phone",
            p.evaluate("""!document.querySelector('.desk-phone').getAnimations({subtree:true}).length &&
             !document.querySelector('.studio-click-burst')"""),
        )
        activate("#studio-back")
        settle("home")
    except BrowserError as e:
        issues.append([str(e)[:600], p.url])
        print(name, p.url, "last", checks[-2:], str(e)[:380], flush=True)
        p.screenshot(path=out / (name + "-failed.png"), scale="css", timeout=8000)
    finally:
        data = {"browser": b.version, "checks": checks, "issues": issues, "languages": traces}
        (out / (name + ".json")).write_text(
            json.dumps(data, indent=2, ensure_ascii=False), encoding="utf8"
        )
        b.close()
    print(name, len(checks), "passed", len(issues), "issues", flush=True)
    return len(issues)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8943/")
    parser.add_argument("--out", default="nav")
    parser.add_argument(
        "--devices", nargs="+", choices=PROFILES, default=["desktop", "iphone", "android"]
    )
    args = parser.parse_args()
    with sync_playwright() as pw:
        failures = sum(exercise(pw, n, args) for n in args.devices)
        raise SystemExit(int(bool(failures)))
