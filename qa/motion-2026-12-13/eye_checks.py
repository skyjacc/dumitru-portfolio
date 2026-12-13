"""Compare exact eye bitmaps and interrupt a deliberately slow first render."""

import argparse
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

HERE = Path(__file__).parent.resolve()
ROOT = HERE.parents[1]
SIZES = [
    (1147, 717, 1),
    (441, 344.5, 3),
    (967, 605, 2),
    (670, 402, 1),
    (1400, 875, 2),
    (740, 570, 3),
    (530, 333, 2),
    (250, 172, 3),
]
COMPARE = """({sources,w,h})=>{
  document.body.style.margin=0;
  const pair=sources.map(s=>{
    const c=document.createElement('canvas');
    c.style.cssText='display:block;width:'+w+'px;height:'+h+'px';
    document.body.append(c);
    const engine = new Function(s+';return createAsciiEye;')()(c);
    const steps=engine.resize();
    if(steps) for(const _ of steps){}
    return {engine,c};
  });
  const poses=[{x:0,y:0,open:1,pupil:.46,split:0,phase:0},
    {x:-.6,y:.32,open:.84,pupil:.53,split:.55,phase:28},
    {x:.91,y:-.54,open:.19,pupil:.4,split:.12,phase:37},
    {x:0,y:0,open:0,pupil:.46,split:0,phase:0}];
  for(let n=0;n<6;n++)poses.push({x:Math.cos(n),y:Math.sin(n),open:(n+1)/6,pupil:.32+n*.04,split:n/5,phase:22+n});

  return poses.map(pose=>{
    const [a,b]=pair.map(({engine,c})=>{
      engine.draw(pose);
      return new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
    });
    if(a.length!==b.length)throw Error('Different canvas lengths');
    let diff=0;
    for(let i=0;i<a.length;i++) if(a[i]!==b[i])diff++;
    return diff;
  });
}"""

# Deliberately hold a single yield to exercise the exact point where an old
# render must either abort or restart. The timer path uses the real browser timer.
HOLD = """(fallback=>{
  window.handoffs=[];
  addEventListener('portfolio:loaderhandoff',e=>handoffs.push(e.detail.reason));
  const proto = CanvasRenderingContext2D.prototype;
  const draw=proto.putImageData;
  window.paints=0;
  proto.putImageData=function(...args){
    if (this.canvas.matches('#studio-loader canvas')) window.paints++;
    return draw.apply(this,args);
  };
  const wait=()=>new Promise(resolve=>{window.resume=resolve;});
  let first=true;
  const text=proto.fillText;
  const timer=window.setTimeout.bind(window);
  proto.fillText=function(...args){
    proto.fillText=text;
    const until=performance.now()+20;
    while(performance.now()<until){}
    if (fallback) {
      window.setTimeout=function(fn,ms,...args){
        if(ms!==0) return timer(fn,ms,...args);
        window.setTimeout=timer;
        return timer(()=>wait().then(()=>fn(...args)),0);
      };
    }
    return text.apply(this,args);
  };
  Object.defineProperty(window,'scheduler',{configurable:true,value:
    fallback ? undefined : {yield:()=>{if(!first)return Promise.resolve();first=false;return wait();}}
  });
})"""
HOME = "window.portfolioEntry?.ready && !portfolioEntry.pending && portfolioEntry.mode==='home'"


def verify_bitmaps(browser, ref):
    old = subprocess.check_output(["git", "show", ref + ":scripts/intro/eye.js"], cwd=ROOT).decode()
    new = (ROOT / "scripts/intro/eye.js").read_text("utf8")
    count = 0
    for width, height, dpr in SIZES:
        page = browser.new_page(device_scale_factor=dpr)
        diffs = page.evaluate(COMPARE, {"w": width, "h": height, "sources": [old, new]})
        page.close()
        assert len(diffs) == 10 and not any(diffs), (width, height, dpr, diffs)
        count += len(diffs)
    return count


def interrupt(browser, base, operation, fallback):
    errors = []
    page = browser.new_page(
        viewport={"width": 390, "height": 844},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=3,
    )
    page.set_default_timeout(12000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.route("**/_vercel/insights/script.js", lambda route: route.fulfill(body=""))
    page.add_init_script(HOLD + ("(true)" if fallback else "(false)"))
    page.goto(base + "/?intro=eye", wait_until="commit")
    page.wait_for_function("typeof window.resume === 'function'")
    assert page.evaluate("paints") == 0
    page.locator("#studio-loader[data-preview]").wait_for()
    if operation == "rotate":
        page.set_viewport_size({"width": 844, "height": 390})
        page.wait_for_function("innerWidth>innerHeight")
        page.evaluate("()=>new Promise(resolve=>requestAnimationFrame(()=>resolve()))")
        page.evaluate("resume()")
        page.wait_for_function("paints>=2")
        width, expected = page.locator("#studio-loader canvas").evaluate("""c=>{
          const w=c.getBoundingClientRect().width;
          const cols=Math.min(204,Math.max(121,Math.round(w/6.05)));
          return [c.width, cols*Math.max(6,Math.round(Math.min(w*2,1960)/cols))];
        }""")
        assert width == expected, (width, expected)
        page.keyboard.press("Escape")
    else:
        if operation == "escape":
            page.keyboard.press("Escape")
        else:
            page.locator("#studio-loader button").tap()
        page.wait_for_function("handoffs.length===1")
        page.evaluate("resume()")
    page.wait_for_function(HOME)
    page.wait_for_timeout(120)
    assert page.evaluate("handoffs") == ["skip"]
    if operation != "rotate":
        assert page.evaluate("paints") == 0
    assert page.locator("#studio-loader").count() == 0
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8946")
    parser.add_argument("--ref", default="2954d41")
    parser.add_argument("--interrupt-only", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        for engine in ("chromium", "webkit"):
            browser = getattr(pw, engine).launch(
                **({"channel": "chrome"} if engine == "chromium" else {})
            )
            if not args.interrupt_only:
                print(
                    engine, verify_bitmaps(browser, args.ref), "identical bitmap pairs", flush=True
                )
            for fallback in (False, True):
                for operation in ("tap", "escape", "rotate"):
                    interrupt(browser, args.url.rstrip("/"), operation, fallback)
                    print(engine, "timer" if fallback else "scheduler", operation, "OK", flush=True)
            browser.close()
