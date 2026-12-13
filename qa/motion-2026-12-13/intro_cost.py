"""Measure uninterrupted CPU spans during preparation of the first frame in Chrome.

Feed both documents through Playwright routes so network conditions are matched.
Change only the test response, without writing instrumentation to the site.
"""

import argparse
import json
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent.resolve()
PROBE = """
window.cost={spans:[],draws:[],start:0,last:0,finish:0};
cost.begin=()=>{cost.start=cost.last=performance.now()};
cost.step=()=>cost.spans.push(performance.now()-cost.last);
"""


def instrument(html, baseline):
    def replace_once(text, old, new):
        assert text.count(old) == 1, old
        return text.replace(old, new)

    # The clock is paused across yields, including the timer fallback.
    start = "engine.resize();" if baseline else "await prepare();"
    html = replace_once(html, start, "cost.begin();" + start + "cost.step();")
    if not baseline:
        html = replace_once(
            html,
            "if (performance.now() < deadline) continue;",
            "if (performance.now() < deadline) continue; cost.step();",
        )
        html = replace_once(
            html,
            "    deadline = performance.now() + 12;",
            "    cost.last = performance.now(); deadline = cost.last + 12;",
        )
    return replace_once(
        html,
        "engine.draw(pose);",
        "const startDraw=performance.now();engine.draw(pose);"
        "cost.draws.push(performance.now()-startDraw);cost.finish ||= performance.now();",
    )


def measure(browser, args, device, run, variant):
    mobile = device == "mobile"
    page = browser.new_page(
        viewport={"width": 390 if mobile else 1366, "height": 844 if mobile else 800},
        is_mobile=mobile,
        has_touch=mobile,
        device_scale_factor=2 if mobile else 1,
    )
    page.set_default_timeout(16000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.add_init_script(PROBE)
    base = args.before if variant == "before" else args.after

    def respond(route):
        response = route.fetch()
        html = instrument(response.text(), variant == "before")
        route.fulfill(response=response, body=html)

    page.route(base.rstrip("/") + "/", respond)
    page.route("**/_vercel/insights/script.js", lambda route: route.fulfill(body=""))
    if args.slow != 1:
        client = page.context.new_cdp_session(page)
        client.send("Emulation.setCPUThrottlingRate", {"rate": args.slow})
    page.goto(base.rstrip("/") + "/", wait_until="commit")
    page.wait_for_function(
        "window.portfolioEntry?.ready && document.querySelector('#studio-home')?.dataset.paperReveal==='done'"
    )
    cost = page.evaluate("JSON.parse(JSON.stringify(window.cost))")
    page.close()
    assert not errors, errors
    assert cost["spans"] and cost["draws"], cost
    cost["first"] = cost["finish"] - cost["start"]
    cost["cpu"] = sum(cost["spans"])
    cost["peak"] = max([*cost["spans"][:-1], cost["spans"][-1] + cost["draws"][0]])
    cost["draw"] = median(cost["draws"])
    (HERE / args.out / f"{device}-{run}-{variant}.json").write_text(
        json.dumps(cost, indent=2), encoding="utf8"
    )
    return cost


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--before", default="http://127.0.0.1:8944")
    parser.add_argument("--after", default="http://127.0.0.1:8946")
    parser.add_argument("--out", default="intro-cost-final")
    parser.add_argument("--slow", default=3, type=int)
    parser.add_argument("--runs", default=3, type=int)
    args = parser.parse_args()
    (HERE / args.out).mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome")
        for device in ["desktop", "mobile"]:
            groups = {"before": [], "after": []}
            for run in range(args.runs):
                for variant in list(groups) if run % 2 == 0 else reversed(groups):
                    result = measure(browser, args, device, run, variant)
                    groups[variant].append(result)
                    print(device, run, variant, "peak", round(result["peak"], 1), flush=True)
            for variant, rows in groups.items():
                print(
                    device,
                    variant,
                    "median",
                    {
                        key: round(median(r[key] for r in rows), 1)
                        for key in ("peak", "first", "cpu", "draw")
                    },
                    flush=True,
                )
        browser.close()
