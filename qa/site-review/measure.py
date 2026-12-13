"""Measure an ordinary visit with real browser timing. Use the same server and channel for A/B."""

import argparse
import json
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright

OBSERVER = """(() => {
  const d = window.sample = { marks: {}, frames: [], shifts: 0, long: [], lcp: null };
  const time = () => Math.round(performance.now());
  const mark = k => { d.marks[k] ??= time() };
  for (const name of ['loaderhandoff','deskready','entrystate','entryintent']) {
    addEventListener('portfolio:' + name, e => mark(e.detail?.mode || e.detail?.target || name));
  }
  for (const type of ['largest-contentful-paint','longtask','layout-shift']) {
    if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        if (type === 'largest-contentful-paint') d.lcp = [Math.round(e.startTime), e.url?.split('/').pop() || e.element?.tagName];
        if (type === 'longtask') d.long.push([Math.round(e.startTime), Math.round(e.duration)]);
        if (type === 'layout-shift' && !e.hadRecentInput) d.shifts += e.value;
      }
    }).observe({type,buffered:true});
  }
  function frame() {
    d.frames.push(time());
    if (window.portfolioRuntime?.ready) mark('native');
    if (document.querySelector('#work-toggle') && window.portfolioEntry?.ready && !document.getElementById('studio-loader') &&
        !document.querySelector('#work-toggle').closest('[inert]')) mark('navigation');
    if (document.querySelector('#studio-home')?.dataset.paperReveal==='done') mark('settled');
    if (window.portfolioEntry?.mode==='work' && !portfolioEntry.pending && window.portfolioRuntime?.ready && !portfolioRuntime.moving) mark('gallery');
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})()"""

SNAPSHOT = """() => {
  const {marks,frames,shifts,long,lcp} = sample;
  const resources = performance.getEntriesByType('resource').map(e => [new URL(e.name).pathname, e.encodedBodySize, Math.round(e.startTime), Math.round(e.responseEnd)]);
  const paints = Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)]));
  const intervals = frames.slice(1).map((f,i)=>f-frames[i]).sort((a,b)=>a-b);
  return {marks,lcp,paints,cls:+shifts.toFixed(4),long,resources, requests:resources.length,
    KiB:Math.round(resources.reduce((s,r)=>s+r[1],0)/1024),p95:intervals[Math.floor(intervals.length*.95)],max:intervals.at(-1),
    blocked:long.reduce((s,v)=>s+Math.max(0,v[1]-50),0),elapsed:Math.round(performance.now())};
}"""


def measure(browser, args, device, run):
    phone = device == "mobile"
    page = browser.new_page(
        viewport={"width": 390 if phone else 1366, "height": 844 if phone else 800},
        is_mobile=phone,
        has_touch=phone,
        device_scale_factor=2 if phone else 1,
    )
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/_vercel/insights/script.js", lambda route: route.fulfill(body=""))
    page.add_init_script(OBSERVER)
    if args.throttle:
        session = page.context.new_cdp_session(page)
        session.send("Network.enable")
        session.send(
            "Network.emulateNetworkConditions",
            {
                "offline": False,
                "latency": 80,
                "downloadThroughput": 500000,
                "uploadThroughput": 125000,
            },
        )
        session.send("Emulation.setCPUThrottlingRate", {"rate": 3})
    try:
        page.bring_to_front()
        page.goto(args.url, wait_until="commit")
        page.wait_for_function("sample.marks.navigation && sample.marks.settled")
        page.wait_for_timeout(1200)
        home = page.evaluate(SNAPSHOT)
        result = {"device": device, "run": run, "home": home, "errors": errors}
        if args.work:
            page.evaluate("sample.clicked = performance.now()")
            button = page.locator("#work-toggle")
            button.tap() if phone else button.click()
            try:
                page.wait_for_function("sample.marks.gallery", timeout=8000)
            except Exception:
                print(
                    page.evaluate("""()=>({
                  entry:document.body.dataset.entry, intent:document.body.dataset.entryTarget,
                  hidden:document.hidden, focus: document.hasFocus(), frames:sample.frames.length,
                  last:sample.frames.at(-1), now:performance.now(), marks:sample.marks,
                  pending:portfolioEntry.pending, moving:portfolioRuntime.moving,
                  active:portfolioRuntime.workOverviewActive,
                  animations:document.getAnimations().map(a=>[a.playState,a.currentTime]).slice(0,6)
                })"""),
                    errors,
                    flush=True,
                )
                raise
            result["work_ms"] = page.evaluate("Math.round(sample.marks.gallery-sample.clicked)")
            result["work"] = page.evaluate(SNAPSHOT)
        dest = Path(args.out)
        dest.mkdir(exist_ok=True, parents=True)
        (dest / f"{device}-{run}.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(
            device,
            run,
            home["marks"],
            home["lcp"],
            home["KiB"],
            home["blocked"],
            result.get("work_ms"),
            errors,
            flush=True,
        )
        return result
    finally:
        page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8943/")
    parser.add_argument("--out", default="qa/site-review/results")
    parser.add_argument("--runs", type=int, default=3)
    parser.add_argument("--throttle", action="store_true")
    parser.add_argument("--work", action="store_true")
    parser.add_argument("--devices", nargs="+", default=["desktop", "mobile"])
    args = parser.parse_args()
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
        for device in args.devices:
            results = [measure(browser, args, device, n) for n in range(1, args.runs + 1)]
            for key in ["navigation", "settled"]:
                print(device, key, median(r["home"]["marks"][key] for r in results))
        browser.close()
