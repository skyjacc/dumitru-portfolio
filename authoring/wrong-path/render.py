"""Export one full year per 24-second silent clip from a local gallery build."""

import argparse
import base64
import math
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parent
SCENES = ("Mist", "Lake", "Whiteout")
SECONDS = 24
FPS = 30
FRAMES = SECONDS * FPS

# Copy the supersampled glyph grid at presentation size. A fixed clock makes
# the output independent of capture speed and prevents dropped frames.
PREPARE = """() => {
    const frame = document.createElement('canvas');
    frame.width = 1280;
    frame.height = 720;
    const ctx = frame.getContext('2d', {alpha: false});
    const world = document.querySelector('#world');
    window.capture = ([t, day, hour]) => {
        pathStudy.drawSeason(t, day, hour);
        ctx.drawImage(world, 0, 0, frame.width, frame.height);
        return frame.toDataURL('image/jpeg', 0.979).split(',')[1];
    };
}"""


def frame_time(name, index):
    progress = index / FRAMES
    day = 1 + (326 + progress * 365) % 365
    center, swing, phase = (16.48, 4.84, 0.086) if name == "Lake" else (13.2, 3.12, 0.009)
    hour = center + swing * math.cos(math.tau * (progress - phase))
    return [index / FPS, day, hour]


def render(page, name):
    html = ROOT / "dist" / (name + ".html")
    target = ROOT / "exports" / (name + ".mp4")
    page.goto(html.as_uri() + "?qa")
    page.wait_for_function("window.pathStudy !== undefined")
    page.evaluate(PREPARE)
    command = [
        "ffmpeg", "-hide_banner", "-loglevel", "error", "-n",
        "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", str(FPS), "-i", "pipe:0",
        "-an", "-vcodec", "libx264", "-preset", "veryfast", "-threads", "3",
        "-crf", "14", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(target),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
        for i in range(FRAMES):
            raw = page.evaluate("args => window.capture(args)", frame_time(name, i))
            encoder.stdin.write(base64.b64decode(raw))
    if encoder.returncode:
        raise subprocess.CalledProcessError(encoder.returncode, command)
    print(target, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scene", choices=SCENES, help="Defaults to all three scenes")
    options = parser.parse_args()
    (ROOT / "exports").mkdir(exist_ok=True)
    names = (options.scene,) if options.scene else SCENES
    for name in names:
        if not (ROOT / "dist" / (name + ".html")).is_file():
            parser.error("Build the gallery with node build.cjs first")
        if (ROOT / "exports" / (name + ".mp4")).exists():
            parser.error(name + ".mp4 already exists. Move it before rendering again.")
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            page = browser.new_page(
                viewport={"width": 1280, "height": 720},
                device_scale_factor=1,
                reduced_motion="reduce",
            )
            for name in names:
                render(page, name)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
