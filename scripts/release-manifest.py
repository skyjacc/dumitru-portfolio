"""Verify the exact-path publish list and optionally export an isolated static site."""

import argparse
import hashlib
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "site"


def collect():
    ignores = (ROOT / ".vercelignore").read_text(encoding="utf-8-sig").splitlines()
    excluded = {".vercelignore"} | {
        line.strip().rstrip("/")
        for line in ignores
        if line.strip() and not line.lstrip().startswith("#")
    }
    files = []
    for path in sorted(ROOT.rglob("*")):
        if not path.is_file():
            continue
        name = path.relative_to(ROOT).as_posix()
        if any(name == prefix or name.startswith(prefix + "/") for prefix in excluded):
            continue
        if not path.resolve().is_relative_to(ROOT) or any(
            p.startswith(".") for p in path.relative_to(ROOT).parts
        ):
            raise ValueError("Unexpected private or linked file: " + name)
        if path.suffix not in {
            ".js",
            ".css",
            ".html",
            ".txt",
            ".webp",
            ".png",
            ".woff2",
            ".mp4",
            ".svg",
            ".jpg",
            ".mjs",
            ".webmanifest",
        } and name not in {"vendor/MOTION-LICENSE.md", "vercel.json"}:
            raise ValueError("Check file before publishing: " + name)
        data = path.read_bytes()
        files.append({"file": name, "sha": hashlib.sha1(data).hexdigest(), "size": len(data)})
    return files


def verify(files):
    public = {item["file"] for item in files}
    needed = {"index.html", "404.html", "robots.txt", "vercel.json", "hero/loader/mask.png"}
    for row in files:
        file = row["file"]
        if file.endswith((".html", ".js", ".css")):
            source = (ROOT / file).read_text("utf8")
            for url in re.findall(
                r"""['"(](/(?:assets/|hero/|vendor/)?[\w./-]+\.(?:js|mjs|css|webp|svg|woff2|mp4|png|jpg))['")]""",
                source,
            ):
                if not url.startswith("/_vercel/"):
                    needed.add(url.lstrip("/"))
    catalogue = json.loads((ROOT / "portfolio-data.json").read_text("utf8"))
    for project in catalogue["projects"]:
        key = project["key"]
        needed.add(f"assets/previews/{key}.webp")
        for i, url in enumerate(project["images"]):
            needed.add(url.lstrip("/"))
            needed.add(f"assets/previews/{key}-{i}.webp")
    needed.update(media["poster"].lstrip("/") for media in catalogue["videoPosters"])
    needed.update(
        f"assets/about/instagram/{name}.jpg"
        for name in ["avatar", *(f"photo-{i}" for i in range(1, 7))]
    )
    if needed - public:
        raise ValueError("Incomplete export: " + str(sorted(needed - public)))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument(
        "--export", type=Path, help="Create a new directory containing only publishable files"
    )
    args = parser.parse_args()
    files = collect()
    verify(files)
    if args.export:
        target = args.export.resolve()
        if target.is_relative_to(ROOT):
            raise ValueError("Export outside site/")
        target.mkdir(parents=True, exist_ok=False)
        for row in files:
            dest = target / row["file"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(ROOT / row["file"], dest)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(files, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(files, ensure_ascii=False))


if __name__ == "__main__":
    main()
