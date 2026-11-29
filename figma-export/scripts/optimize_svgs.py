#!/usr/bin/env python3
"""Copy Printy brand SVGs + decorative SVGs into figma-export/svg/ as clean,
optimized assets: strip hardcoded width/height (keep viewBox), minify, and
rename to the export convention (printy-logo-<variant>.svg, icon-<name>.svg).

Note: brand SVGs are already vector paths (no <text>), so no text-to-outline
step is required. SVGO is applied afterwards when available.
"""
import os
import re

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(REPO, "public")
DST = os.path.join(REPO, "figma-export", "svg")
os.makedirs(DST, exist_ok=True)

# source path (relative to public/) -> target filename
MAP = {
    "branding/svg/printy-logo.svg": "printy-logo-brand.svg",
    "branding/svg/printy-logo-on-dark.svg": "printy-logo-on-dark.svg",
    "branding/svg/printy-logo-mono.svg": "printy-logo-mono.svg",
    "branding/svg/printy-mark.svg": "printy-mark-brand.svg",
    "branding/svg/printy-mark-on-dark.svg": "printy-mark-on-dark.svg",
    "branding/svg/printy-mark-mono.svg": "printy-mark-mono.svg",
    "branding/svg/printy-wordmark.svg": "printy-wordmark-brand.svg",
    "branding/svg/printy-wordmark-on-dark.svg": "printy-wordmark-on-dark.svg",
    "branding/svg/printy-wordmark-mono.svg": "printy-wordmark-mono.svg",
    "favicon.svg": "icon-favicon.svg",
    "home/nairobi-skyline-parallax.svg": "icon-nairobi-skyline.svg",
}


def clean(svg: str) -> str:
    # remove XML/HTML comments
    svg = re.sub(r"<!--.*?-->", "", svg, flags=re.S)
    # strip width/height attributes on the root <svg> (keep viewBox)
    svg = re.sub(r"(<svg\b[^>]*?)\swidth=\"[^\"]*\"", r"\1", svg, flags=re.I)
    svg = re.sub(r"(<svg\b[^>]*?)\sheight=\"[^\"]*\"", r"\1", svg, flags=re.I)
    # ensure xmlns present
    if "xmlns=" not in svg:
        svg = svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"', 1)
    # minify: collapse whitespace between tags, trim
    svg = re.sub(r">\s+<", "><", svg)
    svg = re.sub(r"\s{2,}", " ", svg)
    return svg.strip() + "\n"


for rel, target in MAP.items():
    src = os.path.join(SRC, rel)
    if not os.path.exists(src):
        print(f"SKIP (missing): {rel}")
        continue
    with open(src, "r", encoding="utf-8") as f:
        data = f.read()
    out = clean(data)
    with open(os.path.join(DST, target), "w", encoding="utf-8") as f:
        f.write(out)
    kept_vb = "viewBox" in out
    print(f"OK  {target:34s} viewBox={kept_vb}  {len(out)} bytes")

print("\nWrote", len(MAP), "SVGs to figma-export/svg/")
