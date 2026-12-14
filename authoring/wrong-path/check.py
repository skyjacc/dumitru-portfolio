"""Browser checks for a locally built gallery. Run check.cjs before this file."""

from pathlib import Path

from playwright.sync_api import sync_playwright


DIST = Path(__file__).resolve().parent / "dist"
HOME = "https://kisho.work/?intro=off"
SCENES = ("Mist", "Lake", "Whiteout")

# The actual material mask is narrower than the canvas. Check motion only
# under the pier and sky layers, where the grid represents water or ice.
CHECK_ICE = """() => {
    const study = window.pathStudy;
    const g = study.current.grid;
    for (const day of [325, 343, 357, 1, 18, 24, 53, 68, 96, 187]) {
        study.drawSeason(2, day, 21);
        const first = g.cells.slice();
        study.draw(7);
        let liquid = 0, waves = 0;
        for (let i = 0; i < first.length; i++) {
            if (g.material[i] !== 5) continue;
            const changed = first[i] !== g.cells[i];
            if (g.ice.cover[i] > .9999 && changed) throw Error("Moving ice on day " + day);
            if (g.ice.cover[i] < .01) {
                if (g.frost[i] > 0) throw Error("Snow on liquid water");
                liquid++;
                if (changed) waves++;
            }
        }
        if (liquid > 500 && waves / liquid < .40) throw Error("Still water on day " + day);
        if (day === 24 && g.ice.coverage < .98) throw Error("Missing winter ice");
        if (day === 187 && g.ice.coverage > 0) throw Error("Summer ice");
    }
}"""


def url(file):
    return (DIST / file).as_uri()


def check_scene(page, name, mobile):
    page.goto(url(name + ".html") + "?qa&day=343&hour=21")
    page.wait_for_selector("#stage.ready")
    assert page.evaluate("window.pathStudy.state.stopped")
    assert page.locator("#action").get_attribute("href") == HOME
    assert page.locator("#action").bounding_box()["height"] >= 52
    # WebKit's default Tab policy skips links. Exercise touch separately below.
    if mobile:
        page.locator("#action").focus()
    else:
        page.keyboard.press("Tab")
    assert page.locator("#action").evaluate("a => a === document.activeElement")
    page.locator("#action").blur()
    page.locator("#hold").click()
    page.wait_for_function("!pathStudy.state.stopped && pathStudy.state.time !== 3.62")
    page.locator("#hold").click()
    assert page.evaluate("pathStudy.state.stopped")
    assert page.evaluate("""() => {
        const world = document.querySelector("#world");
        for (const d of [18, 68, 187, 285]) {
            pathStudy.drawSeason(0, d, 14);
            const first = world.toDataURL();
            pathStudy.draw(9);
            if (world.toDataURL() === first) return false;
            pathStudy.draw(pathStudy.state.period);
            if (world.toDataURL() !== first) return false;
        }
        return true;
    }"""), name
    if name == "Lake":
        page.evaluate(CHECK_ICE)
    if mobile:
        page.locator("#action").tap()
    else:
        page.locator("#action").press("Enter")
    page.wait_for_url(HOME)
    assert page.locator("body").inner_text() == "Home"


def check(browser, mobile):
    errors = []
    size = {"width": 390, "height": 844} if mobile else {"width": 1366, "height": 800}
    page = browser.new_page(
        viewport=size,
        is_mobile=mobile,
        has_touch=mobile,
        device_scale_factor=3 if mobile else 1,
        reduced_motion="reduce",
    )
    page.set_default_timeout(12000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url("index.html"))
    assert page.evaluate("Array.from(document.images).every(i => i.naturalWidth)")
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    page.locator('a[href="Year.html"]').click()
    page.wait_for_selector('#preview[aria-busy="false"]')
    page.locator('[data-scene="Lake"]').click()
    page.wait_for_selector('#preview[aria-busy="false"]')
    page.locator("#day").fill("78")  # 18 January, counting from 1 November
    page.locator("#hour").fill("1260")
    page.wait_for_function("document.querySelector('#status').textContent.startsWith('Лёд 100%')")
    assert "18 января" == page.locator("#date").inner_text()
    assert "21:00" == page.locator("#time").inner_text()
    page.locator('[data-scene="Whiteout"]').click()
    page.wait_for_selector('#preview[aria-busy="false"]')
    assert "Whiteout.html?day=18.500000&hour=21.000000" in page.locator("#visit").get_attribute("href")
    page.locator("#play").click()
    page.wait_for_function("Number(document.querySelector('#day').value) > 79")
    page.keyboard.press("Escape")
    assert "Проиграть год" in page.locator("#play").inner_text()
    # Keep the navigation check offline and avoid sending requests to the portfolio.
    page.route("https://kisho.work/**", lambda route: route.fulfill(body="Home", content_type="text/html"))
    for scene in SCENES:
        check_scene(page, scene, mobile)
    assert not errors, errors
    page.close()

    plain = browser.new_page(viewport=size, java_script_enabled=False)
    for scene in SCENES:
        plain.goto(url(scene + ".html"))
        assert plain.locator("h1").is_visible()
        assert plain.locator("#action").is_visible()
        assert plain.locator("#action").get_attribute("href") == HOME
    plain.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        for engine, mobile in ((pw.chromium, False), (pw.webkit, True)):
            browser = engine.launch()
            try:
                check(browser, mobile)
                print(engine.name, "passed")
            finally:
                browser.close()
